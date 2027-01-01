// Local copy of the app with stand-in AI answers, so "npm run dev" needs no Cloudflare account. Password: test
import app from '../src/worker.js';
const AI = { run: async (model, input) => { if (JSON.stringify(input).includes('NOAI')) throw Error('down'); return answer(model, input); } };
const answer = (model, input) => model.includes('whisper')
  ? { text: 'Turkey tacos with black beans' }
  : { choices: [{ message: { content: '```json\n' + JSON.stringify({ name: input.messages[1].content.includes('Mac & Cheese') ? 'Mac & Cheese' : input.messages[1].content.includes('Current draft') ? 'Chicken tacos' : 'Turkey tacos', serves: '4', tags: ['Turkey', 'quick'], note: '', steps: ['Brown the meat to 165°F.', 'Fill the tortillas.'],
    ings: [{ name: 'Ground turkey', amt: '1 lb', aisle: 'Meat and seafood', suggested: false }, { name: 'Tortillas', amt: '8', aisle: 'Pasta, grains and bread', suggested: true }, { name: 'Cumin', amt: '1 tsp', aisle: 'Spices, oils and baking', pantry: true, suggested: true }] }) + '\n```' } }] };
// Made-up recipe sites for trying links locally: recipes.example/good, /noai, /plain, /blocked, /empty, /hop
const PAGE = { '/good': `<head><title>x</title><meta property="og:site_name" content="Test Kitchen"></head><script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":["Recipe"],"name":"Mac &amp; Cheese","recipeYield":["6","6 servings"],"image":[{"url":"/p.jpg"}],"recipeIngredient":["1 lb elbow pasta","2&frac12; cups shredded cheddar, divided","1 tsp kosher salt"],"recipeInstructions":[{"@type":"HowToSection","itemListElement":[{"@type":"HowToStep","text":"Boil the <b>pasta</b>."},{"text":"Stir in the cheese."}]}]}]}</script>`,
  '/noai': '<script type="application/ld+json">{"@type":"Recipe","name":"NOAI soup","recipeIngredient":["2 lbs chicken thighs, diced","1 tsp dried oregano"],"recipeInstructions":["Simmer."]}</script>',
  '/plain': '<body><nav>Home</nav><h1>Chili</h1><p>' + 'Two pounds of ground beef, a can of beans and a big onion go in the pot. '.repeat(3) + '</p></body>', '/empty': '<body>Log in</body>' };
const real = globalThis.fetch;
globalThis.fetch = async (u, o) => { const x = new URL(u); if (x.hostname !== 'recipes.example') return real(u, o);
  if (x.pathname === '/hop') return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/secret' } });
  if (x.pathname === '/blocked') return new Response('no', { status: 403 });
  return PAGE[x.pathname] ? new Response(PAGE[x.pathname], { headers: { 'content-type': 'text/html' } }) : new Response('no', { status: 404 }); };
export default { fetch: (req, env) => app.fetch(req, { APP_PASSWORD: 'test', DB: env.DB, ASSETS: env.ASSETS, AI }) };
