// Saving a recipe from a web page. Most recipe sites describe the recipe in a hidden block meant for
// search engines (schema.org "Recipe"); that is used when it's there, and the page's own words when not.
import { readRecipe } from './ai.js';

const oops = (message, status = 422) => Object.assign(new Error(message), { friendly: true, status });
const INSTEAD = ' Take a screenshot and use the photo option, or paste the text.';

const webAddress = (s, own) => {
  let u; try { u = new URL(s); } catch { throw oops('That doesn’t look like a web link.'); }
  const h = u.hostname;
  if (!/^https?:$/.test(u.protocol) || u.port || u.username || !h.includes('.') || /^[\d.]+$|[:[]|\.(local|internal|localhost)$/.test(h) || h === own) throw oops('That link can’t be used here.');
  return u;
};

// Follows redirects by hand so each new address gets the same check.
const get = async (s, own, accept) => {
  for (let i = 0; i < 6; i++) {
    const u = webAddress(s, own);
    let r; try { r = await fetch(u.href, { redirect: 'manual', signal: AbortSignal.timeout(12000), headers: { accept, 'accept-language': 'en-US,en', 'user-agent': 'Mozilla/5.0 (compatible; FamilyMeals/1.0)' } }); }
    catch { throw oops('That site didn’t answer.' + INSTEAD); }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { s = new URL(r.headers.get('location'), u).href; continue; }
    return { r, url: u.href };
  }
  throw oops('That link kept redirecting.' + INSTEAD);
};

const readUpTo = async (r, max) => { // the first max bytes, and whether that was everything
  const rd = r.body?.getReader(), parts = []; let n = 0, all = true;
  while (rd) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; if (n > max) { all = false; rd.cancel().catch(() => {}); break; } }
  const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  return { bytes: out, all };
};

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘' };
const decode = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return NAMED[e] ?? m;
  const c = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : '';
});
const text = s => decode(decode(String(s ?? '').replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '))).replace(/<[^>]+>/g, ' ').replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];

const findRecipe = (v, depth = 0) => {
  if (!v || typeof v !== 'object' || depth > 6) return null;
  if (!Array.isArray(v) && arr(v['@type']).some(t => /(^|\/)Recipe$/.test(t)) && arr(v.recipeIngredient ?? v.ingredients).length) return v;
  for (const x of Object.values(v)) { const r = findRecipe(x, depth + 1); if (r) return r; }
  return null;
};
const stepsOf = v => arr(v).flatMap(s => typeof s === 'string' ? text(s).split('\n') : s?.itemListElement ? stepsOf(s.itemListElement) : [text(s?.text || s?.name)]).filter(Boolean);
const imageOf = v => { const x = arr(v)[0]; return typeof x === 'string' ? x : x?.url || x?.contentUrl || ''; };

export function parsePage(html) {
  const meta = k => decode(html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*>`, 'i'))?.[0].match(/content=(["'])([\s\S]*?)\1/i)?.[2] || '');
  const about = { site: meta('og:site_name').slice(0, 60), image: meta('og:image') };
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let r; try { r = findRecipe(JSON.parse(m[1].replace(/[\u0000-\u001f]+/g, ' '))); } catch { continue; }
    if (r) return { ...about, image: imageOf(r.image) || about.image, recipe: {
      name: text(r.name), serves: text(arr(r.recipeYield).sort((a, b) => String(b).length - String(a).length)[0]),
      ings: arr(r.recipeIngredient ?? r.ingredients).map(text).filter(Boolean).slice(0, 80), steps: stepsOf(r.recipeInstructions).slice(0, 40) } };
  }
  const title = meta('og:title') || text(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  return { ...about, words: [title, meta('og:description'), text(html.replace(/<(head|nav|footer|header|aside)\b[\s\S]*?<\/\1\s*>/gi, ' '))].filter(Boolean).join('\n\n') };
}

const photo = async (src, base, own) => { // the dish photo is a bonus: any problem just means no photo
  try {
    const { r } = await get(new URL(src, base).href, own, 'image/jpeg,image/png,image/webp');
    const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
    const { bytes, all } = await readUpTo(r, 4e6); if (!all) return null;
    let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return `data:${type};base64,${btoa(s)}`;
  } catch { return null; }
};

export async function readLink(env, link, own) {
  const { r, url } = await get(link.trim(), own, 'text/html');
  if ([401, 402, 403, 429, 503].includes(r.status)) throw oops('That site doesn’t allow apps to read it.' + INSTEAD);
  if (!r.ok) throw oops('That page couldn’t be found. Check the link.');
  if (!/html/.test(r.headers.get('content-type') || '')) throw oops('That link isn’t a web page.' + INSTEAD);
  const page = parsePage(new TextDecoder().decode((await readUpTo(r, 4e6)).bytes)), { recipe } = page;
  if (!recipe && page.words.length < 120) throw oops('I couldn’t find a recipe on that page.' + INSTEAD);
  const image = page.image ? photo(page.image, url, own) : null;
  let draft = null;
  try {
    draft = await readRecipe(env, recipe ? `${recipe.name}\nServes: ${recipe.serves}\n\nIngredients:\n${recipe.ings.join('\n')}\n\nSteps:\n${recipe.steps.join('\n')}` : page.words, null);
  } catch (e) { if (!recipe) throw /AI/.test(e.message) ? e : oops('I couldn’t find a recipe on that page.' + INSTEAD); } // with the site's own list, the app can manage without AI
  return { draft, plain: draft ? null : recipe, image: await image, url, source: page.site || new URL(url).hostname.replace(/^www\./, '') };
}
