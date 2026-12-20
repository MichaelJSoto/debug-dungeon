<!--
Programmer: Michael Soto
Date: 2026-12-15
Version: 1.1
Intent: How Debug Dungeon runs a player's Python safely in the browser: the threat, each wall in order, the known limit, and the test that proves each wall.
Decision: Written for a reviewer reading the repository, with links to the code and tests, so every claim can be checked. Version 1.1 (stage 5): wall 7 gains the recursion limit, the scratch folder and the file reset, and the known limit gains files under /lib.
-->

# How player code is sandboxed

## The threat

Typed rounds run whatever Python the player types. That code is untrusted: it might loop forever, print without end, try to reach the page's JavaScript, or try to send data to another site. Nothing a round does may cost more than that round, and nothing may leave the site.

Python never runs on the page itself. [Pyodide](https://pyodide.org) (CPython compiled to WebAssembly) runs in a module Web Worker, and the site serves Pyodide from its own address, copied from the pinned npm package by [`scripts/copy-pyodide.mjs`](../scripts/copy-pyodide.mjs).

## The walls, in order

1. **The Content Security Policy is the main wall.** Pyodide's internal `_pyodide_core` module can still hand Python JavaScript objects, and through them the JavaScript `Function` constructor. The policy in [`public/_headers`](../public/_headers) stops that route: it has no `'unsafe-eval'`, so a string can't become JavaScript, and `connect-src 'self'` lets the page and its workers talk only to the site itself. `npm run dev` sends no policy, so the dev server is not a sandbox.
   - Tested by: [`tests/e2e/runner.spec.ts`](../tests/e2e/runner.spec.ts) (a round that builds JavaScript from a string gets an error), [`tests/unit/headers.test.ts`](../tests/unit/headers.test.ts) (the policy in `_headers` matches the preview server's), and [`tests/e2e/live.spec.ts`](../tests/e2e/live.spec.ts) (the live site sends it word for word after every deploy).
2. **Worker isolation.** Player code runs in its own worker ([`src/runner/worker.ts`](../src/runner/worker.ts)), never on the page, so it can't touch the page's controls or saved data.
   - Tested by: [`tests/e2e/runner.spec.ts`](../tests/e2e/runner.spec.ts) (the page still answers a click while a round prints in a loop).
3. **A time limit with interrupt and terminate.** A round gets 3 seconds. The player sees the timeout result at once, and [`src/runner/pythonRunner.ts`](../src/runner/pythonRunner.ts) interrupts Python through a `SharedArrayBuffer`. That buffer needs a cross-origin isolated page, which is why every response carries COOP and COEP. If the worker hasn't answered 1 second after the interrupt, the runner terminates it and promotes a warm spare, so a stuck loop costs one round, never the run.
   - Tested by: [`tests/python/sandbox.test.ts`](../tests/python/sandbox.test.ts) (the interrupt in real Pyodide, and a hang past the grace period is terminated and the spare promoted), [`tests/unit/pythonRunner.test.ts`](../tests/unit/pythonRunner.test.ts) (an unanswered interrupt is sent again, and a worker that can't reset is replaced), [`tests/e2e/runner.spec.ts`](../tests/e2e/runner.spec.ts) and the live check that the page is cross-origin isolated.
4. **An output cap.** Printed output stops at 10,000 characters.
   - Tested by: [`tests/python/sandbox.test.ts`](../tests/python/sandbox.test.ts) and [`tests/e2e/runner.spec.ts`](../tests/e2e/runner.spec.ts).
5. **A module block list.** An import blocker in [`src/runner/sandbox.py`](../src/runner/sandbox.py) refuses `js`, `pyodide`, `pyodide_js`, `ctypes` and `micropip` and their submodules, and copies Pyodide already loaded are dropped at boot.
   - Tested by: [`tests/python/sandbox.test.ts`](../tests/python/sandbox.test.ts).
6. **Removed network globals.** Once Pyodide has loaded, [`src/runner/sandboxCore.ts`](../src/runner/sandboxCore.ts) deletes `fetch`, `XMLHttpRequest`, `WebSocket` and `importScripts` from the worker, and Pyodide gets an empty, frozen `jsglobals`. With the block list, this cuts the obvious routes to JavaScript and the network. It is a second layer, not what stops the route in wall 1.
   - Tested by: [`tests/python/sandbox.test.ts`](../tests/python/sandbox.test.ts) and the network probe in [`tests/e2e/runner.spec.ts`](../tests/e2e/runner.spec.ts).
7. **Round resets.** Each round runs in a fresh namespace, and before every round the worker restores the builtins, loaded modules, import hooks and other interpreter state saved at boot. If a reset fails, that worker is never used again.
   - **Recursion.** While the player's code runs, [`src/runner/harness.py`](../src/runner/harness.py) lowers Python's recursion limit to `PLAYER_RECURSION_LIMIT` (400, measured in [`src/runner/harness.ts`](../src/runner/harness.ts)), so a missing base case is a normal RecursionError long before the WebAssembly stack runs out. The harness's own code always runs under the interpreter's limit, and the reset puts that limit back too. A round that raises the limit itself can still overflow the stack; Pyodide then stops for good, and that round fails while the runner replaces the worker, so it costs one round.
   - **Files.** Each round gets a fresh, empty `/scratch` folder as its working folder, made and removed from JavaScript in [`src/runner/files.ts`](../src/runner/files.ts), and a challenge's test files are written there just before each test. Before every round the reset also puts the in-memory file system outside `/lib` and `/proc` back to its boot snapshot: anything a round wrote in `/scratch`, `/tmp`, the home folder or anywhere else is deleted, and folders it locked, removed or swapped for links are put back. The reset works through Emscripten's file system from JavaScript, never through Python's `os`, uses lstat so it never follows a planted link, and ignores permissions while it works.
   - Tested by: [`tests/python/sandbox.test.ts`](../tests/python/sandbox.test.ts) (each known way to carry state between rounds; bottomless recursion on the same worker and the stack overflow backstop; files in `/scratch`, `/tmp` and the home folder, a 5 MB file, and tampered folders; a test's files), [`tests/python/errors.test.ts`](../tests/python/errors.test.ts) (the limit at the top level and in a called function, and the harness's own limit afterwards) and [`tests/e2e/runner.spec.ts`](../tests/e2e/runner.spec.ts) (bottomless recursion in Chrome, Safari's WebKit and Firefox).

## The known limit

One interpreter serves the whole run. A round that rewrites standard library code the harness uses can still affect the same player's later rounds, for example by making a later round skip the interrupt; the terminate path then ends that round. Under the site's policy it still can't reach the page or another site, and it only ever affects the player's own game. The same goes for files under `/lib`, which the file reset leaves alone: a round can rewrite or add a standard library file there, and a later round that imports it runs the changed code. A fresh interpreter per round would close both, at the cost of a slower start to each typed round, and is planned for a later stage.

## Browsers without what the sandbox needs

If a browser has no WebAssembly, no workers, or can't make the page cross-origin isolated, the game never starts Python. The title and typed rounds say "This browser can't run Python here, so typed rounds won't work. Card fights still do. A current Chrome, Edge, Firefox or Safari will run everything." ([`src/app/support.ts`](../src/app/support.ts), tested in [`tests/ui/unsupported.test.tsx`](../tests/ui/unsupported.test.tsx)). CI plays the game in Chrome, Safari's WebKit and Firefox.
