# Debug Dungeon

A browser roguelike that teaches Python. By Michael Soto.

## Getting started

Needs Node 22 or newer.

```sh
npm install
npm run dev
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server. |
| `npm run build` | Type checks and builds the site into `dist/`. |
| `npm run preview` | Serves the built site locally. |
| `npm test` | Runs the unit and Python harness tests with Vitest in Node. |
| `npm run test:e2e` | Builds the site and runs the Playwright tests in Chromium. |

Before the first `npm run test:e2e`, install the browser once with `npx playwright install chromium`.

## Hosting

The site is static. `public/_headers` sets the cross-origin isolation headers and the Content Security Policy for Cloudflare hosting, and the dev and preview servers send the same isolation headers.
