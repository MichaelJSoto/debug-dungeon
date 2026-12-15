# Debug Dungeon

A browser roguelike that teaches Python. By [Michael Soto](https://github.com/MichaelJSoto).

You play an intern on their first day, sent into the company's buggy codebase. The monsters are real programming bugs, and your weapon is code. Normal fights are a card game: you build a deck of code cards (`print`, variables, `if`, loops) and play them against the bug in front of you. Elites and bosses switch to typed rounds, where you write real Python that runs in your browser and has to pass tests. You meet a concept as a card, then prove it by typing it.

This is Stage 1: the game engine and the Python runner, fully tested, with no game screens yet. The page you get from `npm run dev` is a placeholder title.

## Status

Stage 1 includes the seeded random number generator, the card fight rules, run state and Bug Bounty, floor generation with the fixed tutorial floor, the first playable's typed challenges, the sandboxed Python runner and the browser save. Unit and Python tests run in Node. Browser tests run in Chromium in CI.

Next is Stage 2: the screens.

## Getting started

Needs Node 22.18 or newer on the 22 line, or Node 24, or Node 26 and up. Node 23 and 25 are not supported.

```sh
npm install
npm run dev
```

`npm install` also copies the Pyodide runtime into `public/pyodide/` (see below).

## Running the tests

```sh
npm test
```

Runs the unit tests and the Python tests with Vitest in Node. The Python tests run real Pyodide, and the sandbox suite takes about 70 seconds.

```sh
npx playwright install chromium   # once
npm run test:e2e
```

Runs the browser tests in Chromium against a test-mode build served by `vite preview` with the site's real headers.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server with the cross-origin isolation headers. |
| `npm run build` | Type checks and builds the site into `dist/`. |
| `npm run build:e2e` | The same build in test mode, which adds the runner test page and the worker's network probe. Playwright runs it for you. |
| `npm run preview` | Serves `dist/` with the isolation headers and the Content Security Policy. |
| `npm test` | Runs the unit and Python tests with Vitest in Node. |
| `npm run test:e2e` | Runs `build:e2e`, serves it on port 4173 and runs the Playwright tests in Chromium. |

## Folder map

| Folder | What is in it |
| --- | --- |
| `src/core` | Game rules in plain TypeScript: seeded RNG, cards, bugs, fights, runs, floors and the save. |
| `src/challenges` | Typed challenges as data: the prompt, tests, a reference answer, hints and known wrong answers. |
| `src/runner` | The Python runner: the worker, the sandbox, the test harness and the time limit. |
| `tests/unit` | Unit tests for the rules, the challenge data, the runner logic and the headers. |
| `tests/python` | Tests that run real Pyodide in Node: every challenge, error messages, card programs and the sandbox walls. |
| `tests/e2e` | Playwright tests and a bare runner test page that drive the real worker in Chromium. |
| `scripts/` | The postinstall script that copies Pyodide into `public/`. |
| `public/` | Static files, including `_headers` for hosting. |

`src/App.tsx` and `src/main.tsx` are a React scaffold for Stage 2.

All randomness in the rules comes from a seeded RNG, and rule functions return new state instead of changing the old, so any fight or run replays exactly from its seed.

## How player code is sandboxed

Player code is untrusted, so it never runs on the page.

- **Its own worker.** [Pyodide](https://pyodide.org) (CPython compiled to WebAssembly) runs in a module Web Worker. The site serves Pyodide itself: a postinstall script copies its runtime files from the pinned npm package into `public/pyodide/`.
- **Time limit.** A round gets 3 seconds. After that the player gets the timeout result right away, and the runner interrupts Python through a `SharedArrayBuffer`. That buffer is why the site sends COOP and COEP headers: they make the page cross-origin isolated. If the worker has not answered 1 second after the interrupt, the runner terminates it, promotes a warm spare worker and starts a new spare. A stuck loop costs one round, never the run.
- **Output cap.** Printed output is capped at 10,000 characters.
- **Blocked modules.** An import blocker refuses `js`, `pyodide`, `pyodide_js`, `ctypes` and `micropip`, along with their submodules, and any copies Pyodide already imported are dropped at boot.
- **The wall is the Content Security Policy.** Pyodide's internal `_pyodide_core` module can still hand Python JavaScript objects, and through them the JavaScript `Function` constructor. The CSP is what stops that: it has no `'unsafe-eval'`, so a string can't be turned into JavaScript, and `connect-src 'self'` lets the page and its workers connect only to the site itself. A browser test checks that a round going this way gets an error. `npm run dev` sends no CSP, so the dev server is not a sandbox for untrusted code.
- **Second layer.** After Pyodide loads, the worker deletes `fetch`, `XMLHttpRequest`, `WebSocket` and `importScripts`, and Pyodide gets an empty, frozen `jsglobals`. With the block list above, these cut the obvious routes to JavaScript and the network. They are not what stops the route above.
- **Clean rounds.** Player code runs in a fresh namespace, and before every round the worker resets the builtins, loaded modules, import hooks and other interpreter state it saved at boot.

**Known limit.** One interpreter serves the whole run, so code in one round can still tamper with the Python interpreter for that player's own later rounds. Under the site's CSP it cannot reach the page or another site, and the terminate path still ends a stuck round. A fresh interpreter per round is a later option.

## Hosting

The site is static. `public/_headers` sets the cross-origin isolation headers and the Content Security Policy for Cloudflare hosting. The dev server sends the isolation headers, and the preview server sends those plus the same Content Security Policy.

## Author

Michael Soto. [github.com/MichaelJSoto](https://github.com/MichaelJSoto)
