# meal-planner

Our recipes, the week's meals, and a shopping list that goes to Apple Reminders. One shared password. Runs on Cloudflare Workers.

## Set up on Cloudflare

1. In the Cloudflare dashboard, go to **Workers & Pages**, create an application, and import this repository. Keep the name `meal-planner`, leave the build command empty, and use `npx wrangler deploy` as the deploy command.
2. After the first deploy, open the Worker's **Settings**, then **Variables and Secrets**. Add one with the type **Secret**, the name `APP_PASSWORD`, and your password as the value. Deploy it.
3. Open the Worker's address and log in. On an iPhone, use Share, then **Add to Home Screen**.

The database is created on the first deploy, and the starter recipes load on the first visit. Every push to `main` deploys again and keeps your data. Changing `APP_PASSWORD` signs everyone out.

## Where things are

| Path | What it does |
| --- | --- |
| `src/worker.js` | Password check, saved data, photos |
| `src/ai.js` | Speech to text and filling in recipes (Workers AI). Change `MODEL` to try another model |
| `src/link.js` | Saving a recipe from a web link |
| `src/login.js` | Login screen |
| `src/seed.json` | The first recipes. Only used once, on an empty database |
| `public/` | The app itself. Colors are at the top of `styles.css` |

## Run it locally

`npm install`, then `npm run dev`. The password is `test`, and AI answers are stand-ins, so no Cloudflare account is needed.

Never put the real password in this repository.
