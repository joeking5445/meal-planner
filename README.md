# Meal Planner

A small web app for planning the week's dinners. Save recipes, pick what you're cooking, and the shopping list builds itself, sorted by grocery aisle and ready to send to Apple Reminders. It runs on Cloudflare Workers and installs to a phone's home screen like an app.

> Screenshots coming soon: recipe library, the week's plan, and the shopping list.
<!-- Add images to docs/ and link them here, for example: ![The week's plan](docs/week.png) -->

## Why I built it

Planning dinners and writing the grocery list was a weekly chore in our house. I wanted one place to keep our recipes, choose the week's meals in a couple of taps, and have the list land in Reminders without retyping it. It's built for real daily use on two phones, not as a demo.

## Features

- **Recipe library** with photos, tags, servings and notes.
- **Weekly plan:** pick the week's meals, and ingredients from every recipe merge into one list.
- **Shopping list by aisle:** items are grouped by store section and can be sent to Apple Reminders through an Apple Shortcut, or copied.
- **Tap and talk:** say what you want to cook, and AI fills in a draft recipe with ingredients for you to check.
- **Photo or paste:** snap a cookbook page or paste text, and AI turns it into a structured recipe.
- **Save from a link:** paste a recipe URL. The app reads the page's schema.org Recipe data when it has it, and falls back to AI when it doesn't.
- **Siri and the Share sheet:** "Hey Siri, Plan a Meal" opens the app on that meal, and Share, then Save to Meals, imports a recipe from Safari. Nothing saves until you confirm.
- **Stays in sync** across phones by checking for changes every few seconds while the app is open.

## How it's built

| Part | Choice |
| --- | --- |
| Hosting | Cloudflare Workers, serving the API and the static app |
| Data | Cloudflare D1 (SQLite) for recipes, plans and photos |
| AI | Workers AI: Whisper for speech to text, and a vision model for filling in and reading recipes |
| Front end | Plain JavaScript, HTML and CSS, with no framework or build step |
| Install | Web app manifest, so it adds to the home screen |

### Security details

- One shared password, stored only as a Cloudflare secret. Sessions use an HMAC-signed, HttpOnly cookie, and changing the password signs everyone out.
- Login attempts are limited per IP (8 tries per 15 minutes), and the password check runs in constant time.
- Every request goes through the Worker first, so no page, photo or recipe loads without signing in.
- Writes must come from the app's own origin, and responses carry a strict Content Security Policy.
- "Save from a link" refuses local and private addresses and re-checks each redirect, so it can't be used to reach internal services.

## Set up on Cloudflare

1. In the Cloudflare dashboard, go to **Workers & Pages**, create an application, and import this repository. Keep the name `meal-planner`, leave the build command empty, and use `npx wrangler deploy` as the deploy command.
2. After the first deploy, open the Worker's **Settings**, then **Variables and Secrets**. Add one with the type **Secret**, the name `APP_PASSWORD`, and your password as the value. Deploy it.
3. Open the Worker's address and log in. On an iPhone, use Share, then **Add to Home Screen**.

The database is created on the first deploy, and the starter recipes load on the first visit. Every push to `main` deploys again and keeps your data. Changing `APP_PASSWORD` signs everyone out.

## Run it locally

`npm install`, then `npm run dev`. The password is `test`, and AI answers are stand-ins, so no Cloudflare account is needed.

Never put the real password in this repository.

## Where things are

| Path | What it does |
| --- | --- |
| `src/worker.js` | Password check, saved data, photos, security headers |
| `src/ai.js` | Speech to text and filling in recipes (Workers AI). Change `MODEL` to try another model |
| `src/link.js` | Saving a recipe from a web link |
| `src/login.js` | Login screen |
| `src/seed.json` | The first recipes. Only used once, on an empty database |
| `test/` | Local copy of the app with stand-in AI answers |
| `public/` | The app itself. Colors are at the top of `styles.css` |
