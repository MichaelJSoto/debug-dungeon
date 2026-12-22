# Debug Dungeon

A browser roguelike that teaches Python. By [Michael Soto](https://github.com/MichaelJSoto).

**Play it at [dungeon.michaeljsoto.com](https://dungeon.michaeljsoto.com).** It runs in any current browser on a laptop, tablet or phone, with nothing to install.

![A typed round: the senior dev's walkthrough, a missed test, the Rubber Duck explaining it, then the fix passing](docs/media/demo-typed.gif)

You play an intern on their first day, sent into the company's buggy codebase. The monsters are real programming bugs, and your weapon is code. Normal fights are a card game: you build a deck of code cards (`print`, variables, `if`, loops) and play them against the bug in front of you. Elites and bosses switch to typed rounds, where you write real Python that runs in your browser and has to pass tests. You meet a concept as a card, then prove it by typing it.

## Status

Stage 7, version 0.7.0: the small things put off in stage 6, most of them about phones at the largest text and about telling things apart at a glance. At text size 1.5 a phone keeps the cards in view in a fight, the map's room names readable and Done in reach in Settings. In a typed round an error no longer looks like a tip, a button that is off looks off, and a walkthrough sets its code as code. The title now says so when a reload ended a run you had already lost. No rule, card, bug or challenge changed.

Pick a difficulty when a run starts:

- **Beginner:** the syntax hint shows from the start, the full hint is free, a walkthrough with a short worked example opens for each new idea (Walk me through it opens it again), and you keep 50% of your Bug Bounty when a run ends.
- **Student:** hints wait until you ask, the full hint costs 10 Bug Bounty, and you keep 25% of your Bug Bounty when a run ends.

- **Stage 1** built the rules: the seeded random number generator, the card fight rules, run state and Bug Bounty, floor generation with the fixed tutorial floor, the typed challenges, the sandboxed Python runner and the browser save.
- **Stage 2** added every screen: the title and settings, the floor map, card fights in a sketched arena, typed rounds with a code editor and test list, the bug report, rewards, the shop, rest, the end of a run and the tutorial notes, in paper and after hours themes, with high contrast, text up to 1.5 times and reduced motion. Nothing has a countdown: typed challenges solved within a minute earn a small speed bonus, and taking longer costs nothing.
- **Stage 3** put it online: deploys only after every test passes, a check of the live site after each deploy, a run that survives a reload or a new version, a note when a new version is out, performance budgets with a first fight under 3 seconds on a throttled phone, and tests in Chrome, Safari and Firefox.
- **Stage 4** made the run longer and gave it somewhere to go: floor 2 and the Hydra, The Repo with its perks and reference cards, sound made in code, Pass on this room, a save that moved to version 2 without losing anything, and one CI job per browser so the browser tests finish sooner.
- **Stage 5** went one floor deeper: floor 3 and its tier 7 concepts, the Rubber Duck, a sandbox that turns runaway recursion into a plain RecursionError and clears every file a round adds and every change outside the standard library, and a lighter first screen that fetches the rest of the game in the background. A run saved on version 0.4.0 carries on where it was, or, if it can no longer replay the same way, is dropped with a note and never banked twice.
- **Stage 6** made Beginner gentler and polished the rest: the free full hint and the seven walkthroughs on Beginner, a fresh Python for every run of code, fixes from a check of every screen, and the stage 5 leftovers (the comprehension check looks only at the function a round asks for and the functions it calls, the Rubber Duck's closest-name hint reads every branch, sound comes back on an iPhone after a call). A run saved on version 0.5.0 carries on where it was, and a full hint it bought on Beginner keeps the price it paid.
- **Stage 7** finished what stage 6 put off: phone layouts at the largest text, clearer errors, buttons and code in typed rounds, a player's HP bar that no longer shares the bug's red, a word on the card you picked, and a note on the title when a reload ended a lost run. A run saved on version 0.6.0 carries on where it was.

Next: a stretch tier of concepts past floor 3, and a daily run.

## How it fits together

A card fight: the first day's moth, played from the title to its bug report.

![The first fight: playing break and print cards until the Infinite Loop Moth falls](docs/media/demo.gif)

```mermaid
flowchart LR
  subgraph Browser
    Page["Page and React screens"] --> Flow["Flow reducer and game rules"]
    Page -. "when a fight opens" .-> Arena["Phaser arena (draws only)"]
    Page -- "player code" --> Worker["Python worker: Pyodide in WebAssembly"]
    Worker -- "test results" --> Page
  end
  CI["GitHub Actions: tests, then deploy"] --> CF["Cloudflare: static files with COOP, COEP and CSP headers"]
  CF --> Page
  CF --> Worker
```

The page and every control are React. One pure reducer moves the game from screen to screen, Phaser only draws the fight, and player code runs in a separate worker. Cloudflare serves the built files with the headers the sandbox depends on.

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

Runs the unit tests and the Python tests in Node, and the screen tests in jsdom, with Vitest. The count isn't written down here because it changes with every stage, and `vitest list` shows fewer tests than a run does, since some Python tests are made at run time from the challenge data. The Python tests run real Pyodide, and the sandbox suite takes about a minute and a half. The balance tests play 200 seeded fights against every card bug and 200 whole three-floor runs per difficulty with a simple scripted player that takes a different route through each floor from run to run, so a change that makes a bug unbeatable, stops a Beginner reaching the Hydra at least 60% of the time, turns floor 3 into a wall (a Beginner who reaches it must get to the Memory Leak at least 60% of the time, a Student must beat it at least half the time), or makes a floor easier than the one above it fails the build.

```sh
npx playwright install chromium webkit firefox   # once
npm run test:e2e
```

Runs the browser tests (`npx playwright test --list` counts them) against a test-mode build served by `vite preview` with the site's real headers, in Chromium at three sizes (a laptop, a tablet and a phone), plus Safari's WebKit on an iPhone and Firefox on a laptop for the tests that play a run and boot Python. The Chromium tests play the tutorial start to the map with only the keyboard on the laptop and only taps on the tablet and phone, run an accessibility check on every screen in all three looks, check that no screen scrolls sideways at 360 pixels wide or at text size 1.5, and save a screenshot of each screen in both themes. CI runs each browser as its own job, side by side, and keeps the screenshots from every run, pass or fail, as one artifact per browser named `screens-` and the project, such as `screens-desktop`, `screens-phone` or `screens-webkit-phone`. Those artifacts are the place to look at each screen of a build without running it.

A test-mode build also takes a few address options, so a test can open any screen directly, for example `?seed=e2e-screens&room=r1b` for a shop or `?tutorial&room=tut-t1` for a tutorial typed round, plus `theme=afterHours`, `contrast=high` and `scale=1.5`. The real build leaves this code out.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server with the cross-origin isolation headers. |
| `npm run build` | Type checks and builds the site into `dist/`. |
| `npm run check:entry` | After a build, checks that the first screen does not load Phaser, CodeMirror, any screen past the title, the Rubber Duck's note, the sound recipes or the game's words, and that every part fits its gzip budget. CI runs it. |
| `npm run check:dist` | After a build, checks that the upload fits Cloudflare's free plan and holds no build-only or test files. CI runs it. |
| `npm run build:e2e` | The same build in test mode, which adds the runner test page and the worker's network probe. Playwright runs it for you. |
| `npm run preview` | Serves `dist/` with the isolation headers and the Content Security Policy. |
| `npm test` | Runs the unit, Python and screen tests with Vitest. |
| `npm run test:e2e` | Runs `build:e2e`, serves it on port 4173 and runs the Playwright tests in Chromium, WebKit and Firefox. |
| `npm run record:demo` | Builds the site, plays the first fight in Chromium and writes `docs/media/demo.gif` (needs ffmpeg). |
| `npm run record:demo -- typed` | Builds a test bundle, plays a Beginner typed round in Chromium (the walkthrough, a miss, the Rubber Duck, the fix) and records it as a second clip (needs ffmpeg). |
| `npm run deploy` | Publishes `dist/` to Cloudflare. CI does this after the tests pass; see [docs/deploying.md](docs/deploying.md). |

## Folder map

| Folder | What is in it |
| --- | --- |
| `src/core` | Game rules in plain TypeScript: seeded RNG, cards, bugs and their tougher copies on floor 2, fights, runs, floors, perks and the save with its version 1 to 2 move. |
| `src/challenges` | Typed challenges as data: the prompt, tests, a reference answer, hints and known wrong answers. |
| `src/runner` | The Python runner: the worker, the sandbox, the test harness, the time limit, the file reset between rounds and the Rubber Duck's explanations. |
| `src/game` | The game flow: one pure reducer, the list of actions a screen can send, and the run log that replays a run after a reload. |
| `src/app` | The React shell: holds the game and the save, holds the Python runner and the sound for a run, and picks the screen to show. |
| `src/screens` | One file per screen, with folders for the fight, the typed round, the map, the screens between rooms, The Repo and the tutorial notes. |
| `src/ui` | Shared pieces and the look: buttons, the sheet, card faces, the live region, design tokens, fonts and settings. |
| `src/arena` | The Phaser arena that draws the fight in a hand-sketched style, loaded only when a fight opens. |
| `src/sound` | Every sound effect as a small recipe played with the Web Audio API, loaded on the first press. No audio files. |
| `src/content` | Words as data: bug report text, the senior dev's notes, the perk words and The Repo's reference cards. |
| `tests/unit` | Unit tests for the rules, the challenge data, the runner logic and the headers. |
| `tests/ui` | Screen tests with Testing Library in jsdom, using a fake runner and in-memory storage. |
| `tests/python` | Tests that run real Pyodide in Node: every challenge, error messages, card programs and the sandbox walls. |
| `tests/e2e` | Playwright tests, with small test pages for the runner, arena, fight, typed round, map and between screens, and the live site check. |
| `tests/support` | The scripted greedy player the balance tests and the game flow tests share. |
| `scripts/` | The postinstall script that copies Pyodide into `public/`, the budget and upload checks, and the demo recorder. |
| `public/` | Static files: `_headers` for hosting, the favicon, the sharing card, the 404 page and robots.txt. |
| `docs/` | How the site is deployed and how player code is sandboxed. |

All randomness in the rules comes from a seeded RNG, and rule functions return new state instead of changing the old, so any fight or run replays exactly from its seed.

## How the screens are built

- **One flow.** `src/game/flow.ts` is a single pure reducer that takes the player from the title through every room to the end of a run. Screens send it a small set of actions with plain data. Anything random or timed, such as a seed, a time or a runner result, is chosen outside and passed in, so a whole run replays from its actions. An action that doesn't fit the current screen changes nothing, so a double tap is harmless. The save is written whenever the game changes.
- **React owns every control and word.** Buttons, cards, the code editor, the test list and every line of text are React, so the keyboard, screen readers and text size all work the same on every screen. A live region reads out each step of a turn as it plays.
- **Phaser only draws.** During a fight, Phaser draws the bug in a hand-sketched style with Rough.js, along with the hits on both sides, inside a canvas that screen readers skip. The fight screen plays the turn's steps on its own clock and the arena follows, and any key or tap skips to the end.
- **One palette.** `src/ui/tokens.ts` holds the colors, spacing, type and motion. The page reads them as CSS variables and the arena reads the same values, so the two always match in every theme and in high contrast.
- **Light first screen.** Only the title and Settings ship in the first download. Every other screen, and the game's words (challenge prompts, bug reports, the senior dev's notes and walkthroughs), load later: once the title has shown, the app fetches the screens in the background in the order a run meets them, and a screen that is still loading shows a stand-in, never a blank page. Phaser and the CodeMirror editor load when a fight or a typed round opens, the sound recipes on the first press and the Rubber Duck's note when Ask the duck appears. A plain text box stands in until the editor arrives, and a failed load offers Try again at no cost to the player. `npm run check:entry` checks every one of these parts and fails the build if any of them slips into the first screen.

## How it ships

- **Tests first, then deploy.** Every push runs the unit, Python and screen tests, the build, and the browser tests. Only a push to `main` that passes all of them deploys, and then a check of the live site confirms the headers, cross-origin isolation, the new version, how Pyodide is served, that test pages stay offline, and that the first day reaches the first fight. Setup and rollback are in [docs/deploying.md](docs/deploying.md).
- **Budgets.** `npm run check:entry` fails the build if a part grows past its budget, and a phone test fails if the first fight takes more than 3 seconds to become playable with a 4 times slower CPU on a Fast 4G connection. Python starts loading only once the first fight is on screen, so it never competes with it.
- **Safe across updates.** Every build carries its version, and a page left open when a new version ships says "A new version of Debug Dungeon is out. Reload to play it, and your run picks up where you left off." The run is saved as a log of the player's own actions and replayed on load, so a reload, a closed tab or a new version offers Continue run. A run from an older version that no longer replays the same way is dropped with a note, and banked Bug Bounty is kept.

| Part (gzip) | Stage 7 build | Budget |
| --- | --- | --- |
| First screen JavaScript | 91.1 kB | 92 kB |
| First screen CSS | 5.7 kB | 6 kB |
| Phaser, loaded when the first fight opens | 411.2 kB | 430 kB |
| CodeMirror editor, loaded when the first typed round opens | 121.2 kB | 130 kB |
| Each screen past the title, fetched in the background | 0.6 to 11.7 kB (the typed round, with the walkthroughs, is the largest) | none |
| The Repo, loaded when it opens | 3.1 kB | none |
| The Rubber Duck's note, loaded when Ask the duck appears | 8.1 kB | none |
| Sound recipes, loaded on the first press | 1.1 kB | none |

The first screen dropped from 115.0 kB in stage 4 to 90.0 kB in stage 5, and its budget sits 2 kB above that, so a real jump fails the check while normal drift does not. Stages 6 and 7 keep it at about 91 kB: the walkthroughs load with the typed round, never with the first screen.

## Privacy

No analytics, no trackers, no ads and no accounts. Nothing loads from another site: the fonts, Pyodide and every image are served by the game itself, and the Content Security Policy blocks anything else. Your save stays in your own browser.

## How player code is sandboxed

Player code is untrusted, so it never runs on the page. It runs in Pyodide inside its own Web Worker, with a 3 second limit enforced by an interrupt and, if needed, by replacing the worker, an output cap, a module block list, the network globals removed, a recursion limit that turns runaway recursion into a plain RecursionError, and a fresh worker for every run of code, so nothing one run changes reaches the next (a reset inside each worker stays as a second wall). The main wall is the Content Security Policy: no `'unsafe-eval'`, and connections only to the site itself. What is left is that a run can change how that same run is checked, in that player's own game only. The full write-up, with each wall's test, is in [docs/sandboxing.md](docs/sandboxing.md).

## Author

Michael Soto. [github.com/MichaelJSoto](https://github.com/MichaelJSoto)
