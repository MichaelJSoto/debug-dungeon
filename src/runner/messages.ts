/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: The runner's player-facing lines that more than one part of the sandbox shares.
 * Decision: Each line lives here once, with no Vite or Pyodide imports, so the harness, the import blocker, the runner and every test read the same words and cannot drift. Version 1.1 (stage 6, Task 6): the file clash error's name and plain line join them; the harness stops a printed-output round whose tests need two different files with the same name before the player's code runs, and the line says plainly that the mistake is the dungeon's, not the player's.
 */

/** What the import blocker raises for a module kept out of the sandbox; it is also the plain line for a blocked round. */
export const BLOCKED_MESSAGE = "That module isn't available in the dungeon."

/** The plain line for a round stopped because the player's code never finished. */
export const TIMEOUT_MESSAGE = 'Your loop never ended, so I stopped it after a few seconds.'

/** The error name a round reports when two of a printed-output round's tests need different files with the same name, so the later file would overwrite the earlier one. */
export const FILE_CLASH_ERROR = 'FileClash'

/** The plain line for a round stopped by a file clash, which is a mistake in the challenge, never in the player's code. */
export const FILE_CLASH_MESSAGE = "This round's tests need two different files with the same name, so it can't be checked fairly. That's a mistake in the dungeon, not in your code."
