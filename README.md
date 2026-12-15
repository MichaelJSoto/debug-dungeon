# Debug Dungeon

A browser roguelike that teaches Python. By [Michael Soto](https://github.com/MichaelJSoto).

You play an intern on their first day, sent into the company's buggy codebase. The monsters are real programming bugs, and your weapon is code. Normal fights are a card game: you build a deck of code cards (`print`, variables, `if`, loops) and play them against the bug in front of you. Elites and bosses switch to typed rounds, where you write real Python that runs in your browser and has to pass tests. You meet a concept as a card, then prove it by typing it.

This is Stage 2: the first playable. You can start a run, play the tutorial floor with notes from the senior dev, fight the four first-floor bugs with cards, type Python against the elite and the boss, and spend Bug Bounty in the shop, all on a laptop, tablet or phone.

## Status

Stage 1 built the rules: the seeded random number generator, the card fight rules, run state and Bug Bounty, floor generation with the fixed tutorial floor, the typed challenges, the sandboxed Python runner and the browser save.

Stage 2 adds every screen of the first playable: the title and settings, the floor map, card fights in a sketched arena, typed rounds with a code editor and test list, the bug report, rewards, the shop, rest, the end of a run and the tutorial notes. It has paper and after hours themes, a high contrast option, text sizes up to 1.5 times and reduced motion. Nothing in the game has a countdown: solving typed challenges within a minute each earns a small speed bonus, and taking longer costs nothing.

Next is Stage 3: The Repo, more floors, sound, deploying the site and a performance budget.

## Getting started

Needs Node 22.18 or newer on the 22 line, or Node 24, or Node 26 and up. Node 23 and 25 are not supported.

```sh
npm install
npm run dev
```

Then open http://localhost:5173 and press Start your first day to play the tutorial floor, or New run once it is done. `npm install` also copies the Pyodide runtime into `public/pyodide/` (see below). Python loads in the background during the first card fights, so the first typed round is ready when you reach it.

To play the build the way it ships, with the Content Security Policy on:

```sh
npm run build
npm run preview
```

## Running the tests

```sh
npm test
```

Runs the unit tests and the Python tests in Node, and the screen tests in jsdom, with Vitest. The Python tests run real Pyodide, and the sandbox suite takes about 70 seconds.

```sh
npx playwright install chromium   # once
npm run test:e2e
```

Runs the browser tests in Chromium against a test-mode build served by `vite preview` with the site's real headers, at three sizes: a laptop, a tablet and a phone. They play the tutorial start to the map with only the keyboard on the laptop and only taps on the tablet and phone, run an accessibility check on every screen in all three looks, check that no screen scrolls sideways at 360 pixels wide or at text size 1.5, and save a screenshot of each screen in both themes. CI keeps the screenshots from every run as the `screens` artifact.

A test-mode build also takes a few address options, so a test can open any screen directly, for example `?seed=e2e-screens&room=r1b` for a shop or `?tutorial&room=tut-t1` for a tutorial typed round, plus `theme=afterHours`, `contrast=high` and `scale=1.5`. The real build leaves this code out.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server with the cross-origin isolation headers. |
| `npm run build` | Type checks and builds the site into `dist/`. |
| `npm run check:entry` | After a build, checks that the first screen does not load Phaser or CodeMirror and prints each part's gzip size. CI runs it. |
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
| `src/game` | The game flow: one pure reducer and the list of actions a screen can send. |
| `src/app` | The React shell: holds the game and the save, holds the Python runner for a run, and picks the screen to show. |
| `src/screens` | One file per screen, with folders for the fight, the typed round, the map, the screens between rooms and the tutorial notes. |
| `src/ui` | Shared pieces and the look: buttons, the sheet, card faces, the live region, design tokens, fonts and settings. |
| `src/arena` | The Phaser arena that draws the fight in a hand-sketched style, loaded only when a fight opens. |
| `src/content` | Words as data: bug report text and the senior dev's tutorial notes. |
| `tests/unit` | Unit tests for the rules, the challenge data, the runner logic and the headers. |
| `tests/ui` | Screen tests with Testing Library in jsdom, using a fake runner and in-memory storage. |
| `tests/python` | Tests that run real Pyodide in Node: every challenge, error messages, card programs and the sandbox walls. |
| `tests/e2e` | Playwright tests, with small test pages for the runner, arena, fight, typed round, map and between screens. |
| `scripts/` | The postinstall script that copies Pyodide into `public/`, and the first screen check. |
| `public/` | Static files, including `_headers` for hosting. |

All randomness in the rules comes from a seeded RNG, and rule functions return new state instead of changing the old, so any fight or run replays exactly from its seed.

## How the screens are built

- **One flow.** `src/game/flow.ts` is a single pure reducer that takes the player from the title through every room to the end of a run. Screens send it a small set of actions with plain data. Anything random or timed, such as a seed, a time or a runner result, is chosen outside and passed in, so a whole run replays from its actions. An action that doesn't fit the current screen changes nothing, so a double tap is harmless. The save is written whenever the game changes.
- **React owns every control and word.** Buttons, cards, the code editor, the test list and every line of text are React, so the keyboard, screen readers and text size all work the same on every screen. A live region reads out each step of a turn as it plays.
- **Phaser only draws.** During a fight, Phaser draws the bug in a hand-sketched style with Rough.js, along with the hits on both sides, inside a canvas that screen readers skip. The fight screen plays the turn's steps on its own clock and the arena follows, and any key or tap skips to the end.
- **One palette.** `src/ui/tokens.ts` holds the colors, spacing, type and motion. The page reads them as CSS variables and the arena reads the same values, so the two always match in every theme and in high contrast.
- **Light first screen.** Phaser and the CodeMirror editor load only when a fight or a typed round opens. A plain text box stands in until the editor arrives, and a failed load offers Try again at no cost to the player. `npm run check:entry` fails the build if either one slips into the first screen.

Sizes from the Stage 2 build, gzipped, as the starting point for Stage 3's performance budget:

| Part | Size |
| --- | --- |
| First screen JavaScript | 103.4 kB |
| First screen CSS | 4.0 kB |
| Phaser, loaded when the first fight opens | 411.2 kB |
| CodeMirror editor, loaded when the first typed round opens | 121.1 kB |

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
