/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: The runner's player-facing lines that more than one part of the sandbox shares.
 * Decision: Each line lives here once, with no Vite or Pyodide imports, so the harness, the import blocker, the runner and every test read the same words and cannot drift.
 */

/** What the import blocker raises for a module kept out of the sandbox; it is also the plain line for a blocked round. */
export const BLOCKED_MESSAGE = "That module isn't available in the dungeon."

/** The plain line for a round stopped because the player's code never finished. */
export const TIMEOUT_MESSAGE = 'Your loop never ended, so I stopped it after a few seconds.'
