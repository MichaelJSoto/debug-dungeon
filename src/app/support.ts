/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Says whether this browser can run the Python rounds, so a browser that can't gets a clear note instead of an interpreter that never boots.
 * Decision: Pyodide needs WebAssembly, the sandbox needs a Web Worker, and stopping a runaway loop needs a cross-origin isolated page (shared memory), so all three must be there. The check reads them from an object it is given, so tests can try each one missing. The title's copy of the note adds that typed rooms can be passed, for no reward, so a player knows before a run that they can still play; the typed screen keeps the note as it is, with its own pass button.
 */

/** The fixed unsupported browser line from the design. */
export const UNSUPPORTED_NOTE = "This browser can't run Python here, so typed rounds won't work. Card fights still do. A current Chrome, Edge, Firefox or Safari will run everything."

/** The unsupported note as the title shows it, with the sentence that says typed rooms can still be passed. */
export const TITLE_UNSUPPORTED_NOTE = `${UNSUPPORTED_NOTE} You can still play: typed rooms can be passed, for no reward.`

/** The parts of the page the check reads. */
export interface SupportEnv {
  WebAssembly?: unknown
  Worker?: unknown
  crossOriginIsolated?: boolean
}

// Says whether the Python rounds can run in a page with these parts.
export function browserSupport(env: SupportEnv): { python: boolean } {
  return { python: env.WebAssembly !== undefined && env.Worker !== undefined && env.crossOriginIsolated === true }
}
