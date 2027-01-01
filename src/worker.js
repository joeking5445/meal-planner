// Meal planner: login, saved data, photos and AI. The pages themselves live in /public.
import seed from './seed.json';
import { loginPage } from './login.js';
import { readLink } from './link.js';
import { transcribe, fillMeal, readRecipe } from './ai.js';

const COLS = ['recipes', 'week', 'extras', 'checks'];
const OPEN = new Set(['/icon-180.png', '/icon-512.png', '/manifest.webmanifest']); // the only files served without the password
const DAYS = 180;
const MAX_TRIES = 8, TRY_WINDOW = 15 * 60e3;

class Oops extends Error { constructor(status, message) { super(message); this.status = status; } }

/* ---------- database: tables are made, and the first recipes loaded, on the first visit ---------- */
let ready;
const setup = env => ready ??= (async () => {
  await env.DB.batch([
    'CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (col, id))',
    'CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, data BLOB NOT NULL)',
    'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS tries (ip TEXT NOT NULL, at INTEGER NOT NULL)',
  ].map(s => env.DB.prepare(s)));
  if (await env.DB.prepare("SELECT 1 FROM meta WHERE k = 'seeded'").first()) return;
  await env.DB.batch([
    ...Object.entries(seed).map(([id, r]) => env.DB.prepare("INSERT OR IGNORE INTO docs VALUES ('recipes', ?, ?)").bind(id, JSON.stringify(r))),
    env.DB.prepare("INSERT OR IGNORE INTO meta VALUES ('seeded', 1), ('rev', 1)"),
  ]);
})().catch(e => { ready = undefined; throw e; });

/* ---------- login ---------- */
const enc = new TextEncoder();
const sign = async (secret, text) => {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
};
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < b.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

// The cookie is signed with the password, so changing the password signs everyone out.
const signedIn = async (req, env) => {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)meals=(\d+)\.([0-9a-f]{64})(?:;|$)/);
  return !!m && +m[1] > Date.now() && same(m[2], await sign(env.APP_PASSWORD, 'session.' + m[1]));
};

async function login(req, env, url) {
  const ip = req.headers.get('cf-connecting-ip') || 'local', now = Date.now();
  await env.DB.prepare('DELETE FROM tries WHERE at < ?').bind(now - TRY_WINDOW).run();
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM tries WHERE ip = ?').bind(ip).first();
  if (n >= MAX_TRIES) return page(loginPage('Too many tries. Wait 15 minutes, then try again.'), 429);
  const given = String((await req.formData()).get('password') || '');
  if (!same(await sign('compare', given), await sign('compare', env.APP_PASSWORD))) {
    await env.DB.prepare('INSERT INTO tries VALUES (?, ?)').bind(ip, now).run();
    return page(loginPage('That password isn’t right.'), 401);
  }
  await env.DB.prepare('DELETE FROM tries WHERE ip = ?').bind(ip).run();
  const exp = now + DAYS * 864e5, secure = url.protocol === 'https:' ? '; Secure' : '';
  return new Response(null, { status: 303, headers: {
    location: '/', 'set-cookie': `meals=${exp}.${await sign(env.APP_PASSWORD, 'session.' + exp)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure}` } });
}

/* ---------- api ---------- */
const json = (v, status = 200) => Response.json(v, { status, headers: { 'cache-control': 'no-store' } });
const page = (html, status = 200) => new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
const getRev = async env => (await env.DB.prepare("SELECT v FROM meta WHERE k = 'rev'").first())?.v ?? 0;

const bytes = async (req, max, what) => {
  if (+req.headers.get('content-length') > max) throw new Oops(413, what + ' is too large');
  const b = await req.arrayBuffer();
  if (b.byteLength > max) throw new Oops(413, what + ' is too large');
  if (!b.byteLength) throw new Oops(400, what + ' is empty');
  return b;
};
const body = async (req, max) => {
  const b = await bytes(req, max, 'That');
  try { return JSON.parse(new TextDecoder().decode(b)); } catch { throw new Oops(400, 'That request wasn’t understood'); }
};

async function api(req, env, url) {
  const at = req.method + ' ' + url.pathname;
  if (at === 'GET /api/state') {
    const rev = await getRev(env);
    if (+url.searchParams.get('rev') === rev) return json({ rev });
    const out = { rev, recipes: {}, week: {}, extras: {}, checks: {} };
    for (const d of (await env.DB.prepare('SELECT col, id, data FROM docs').all()).results) if (out[d.col]) out[d.col][d.id] = JSON.parse(d.data);
    return json(out);
  }
  if (at === 'POST /api/ops') { // [{col, id, data}], where data null deletes; all of them save or none do
    const { ops } = await body(req, 1.5e6);
    if (!Array.isArray(ops) || !ops.length || ops.length > 400) throw new Oops(400, 'Nothing to save');
    const run = ops.map(({ col, id, data }) => {
      if (!COLS.includes(col) || typeof id !== 'string' || !/^[\w-]{1,120}$/.test(id)) throw new Oops(400, 'That can’t be saved');
      if (data === null) return env.DB.prepare('DELETE FROM docs WHERE col = ? AND id = ?').bind(col, id);
      if (typeof data !== 'object' || Array.isArray(data)) throw new Oops(400, 'That can’t be saved');
      return env.DB.prepare('INSERT INTO docs VALUES (?, ?, ?) ON CONFLICT (col, id) DO UPDATE SET data = excluded.data').bind(col, id, JSON.stringify(data));
    });
    await env.DB.batch([...run, env.DB.prepare("UPDATE meta SET v = v + 1 WHERE k = 'rev'")]);
    return json({ ok: true });
  }
  if (at === 'POST /api/photo') {
    const b = await bytes(req, 1.5e6, 'That photo'), h = new Uint8Array(b);
    if (h[0] !== 0xff || h[1] !== 0xd8) throw new Oops(415, 'Photos need to be JPEG');
    const id = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO photos VALUES (?, ?)').bind(id, b).run();
    return json({ id });
  }
  if (req.method === 'GET' && url.pathname.startsWith('/api/photo/')) {
    const p = await env.DB.prepare('SELECT data FROM photos WHERE id = ?').bind(url.pathname.slice(11)).first();
    if (!p) throw new Oops(404, 'No such photo');
    return new Response(new Uint8Array(p.data), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable' } });
  }
  if (at === 'POST /api/voice') return json({ text: await transcribe(env, await bytes(req, 6e6, 'That recording')) });
  if (at === 'POST /api/fill') { const { said, current } = await body(req, 2e5); return json(await fillMeal(env, String(said || ''), current)); }
  if (at === 'POST /api/read') { const { text, image } = await body(req, 5e6); return json(await readRecipe(env, String(text || ''), image)); }
  if (at === 'POST /api/link') { const { url: link } = await body(req, 1e4); return json(await readLink(env, String(link || ''), url.hostname)); }
  throw new Oops(404, 'Not found');
}

/* ---------- every request ---------- */
const HEADERS = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'strict-transport-security': 'max-age=31536000', 'x-robots-tag': 'noindex',
};

async function route(req, env, url) {
  const path = url.pathname, isApi = path.startsWith('/api/'), write = req.method !== 'GET' && req.method !== 'HEAD';
  if (OPEN.has(path)) return env.ASSETS.fetch(req);
  if (!env.APP_PASSWORD) return page(loginPage('Almost there: add a secret named APP_PASSWORD to this Worker in Cloudflare, then reload.', false), 503);
  if (write && req.headers.get('origin') !== url.origin) throw new Oops(403, 'That request came from another site');
  await setup(env);
  if (path === '/login') return req.method === 'POST' ? login(req, env, url) : page(loginPage());
  if (!await signedIn(req, env)) return isApi ? json({ error: 'Signed out' }, 401) : Response.redirect(url.origin + '/login', 302);
  if (path === '/logout' && write) return new Response(null, { status: 303, headers: { location: '/login', 'set-cookie': 'meals=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' } });
  if (isApi) return api(req, env, url);
  return env.ASSETS.fetch(req);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    let res;
    try { res = await route(req, env, url); }
    catch (e) {
      if (!(e instanceof Oops) && !e.friendly) console.error(e);
      res = json({ error: e instanceof Oops || e.friendly ? e.message : 'Something went wrong. Try again.' }, e.status || 500);
    }
    res = new Response(res.body, res);
    for (const k in HEADERS) res.headers.set(k, HEADERS[k]);
    return res;
  },
};
