// Local copy of the app with stand-in AI answers, so "npm run dev" needs no Cloudflare account. Password: test
import app from '../src/worker.js';
const AI = { run: async (model, input) => model.includes('whisper')
  ? { text: 'Turkey tacos with black beans' }
  : { choices: [{ message: { content: '```json\n' + JSON.stringify({ name: input.messages[1].content.includes('Current draft') ? 'Chicken tacos' : 'Turkey tacos', serves: '4', tags: ['Turkey', 'quick'], note: '', steps: ['Brown the meat to 165°F.', 'Fill the tortillas.'],
    ings: [{ name: 'Ground turkey', amt: '1 lb', aisle: 'Meat and seafood', suggested: false }, { name: 'Tortillas', amt: '8', aisle: 'Pasta, grains and bread', suggested: true }, { name: 'Cumin', amt: '1 tsp', aisle: 'Spices, oils and baking', pantry: true, suggested: true }] }) + '\n```' } }] } };
export default { fetch: (req, env) => app.fetch(req, { APP_PASSWORD: 'test', DB: env.DB, ASSETS: env.ASSETS, AI }) };
