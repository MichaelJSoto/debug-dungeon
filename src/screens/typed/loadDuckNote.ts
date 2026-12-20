/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: Loads the Rubber Duck's note as a part of its own, so its words, fingerprints and sketch download only once a failed run shows Ask the duck.
 * Decision: The same shape as the screens' loader: a part that has arrived is kept so the note shows at once with no stand-in, two asks on the way share one load, and a failed load is forgotten so Try again asks the network again. The typed screen starts the load as soon as the button appears, so by the time the player presses it the note is usually there.
 */
import type { DuckNote } from './DuckNote.tsx'

/** The Duck's note module, the way React.lazy wants it. */
export interface DuckNoteModule {
  default: typeof DuckNote
}

/** The note once it has arrived. */
let arrived: DuckNoteModule | undefined

/** The load still on its way, shared by everyone who asks. */
let onTheWay: Promise<DuckNoteModule> | undefined

// Returns the note's module if it has arrived, or undefined if it hasn't yet.
export function arrivedDuckNote(): DuckNoteModule | undefined {
  return arrived
}

// Loads the note: at once if it has arrived, by joining a load on its way, otherwise by asking the network; a failed load is forgotten so the next ask tries again.
export function loadDuckNote(): Promise<DuckNoteModule> {
  if (arrived) return Promise.resolve(arrived)
  onTheWay ??= import('./DuckNote.tsx').then(
    (m) => {
      arrived = { default: m.DuckNote }
      onTheWay = undefined
      return arrived
    },
    (error: unknown) => {
      onTheWay = undefined
      throw error
    },
  )
  return onTheWay
}
