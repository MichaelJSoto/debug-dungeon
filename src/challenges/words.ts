/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: Loads the full typed challenges (prompts, tests, hints, reference answers) as a part of their own, for code in the first screen that needs them later: the Python runner.
 * Decision: The challenges' words are most of their weight and floor 3 adds more, so they stay out of the first screen's download; the typed screen, which loads later anyway, imports them directly, and the runner asks here. One load is shared by every caller, so rounds asked for in a row still run in that order, and a failed load is forgotten so the next ask tries the network again.
 */
import type { Challenge } from './types.ts'

/** The load on its way or done, shared by every caller; null before the first ask and after a failure. */
let table: Promise<Record<string, Challenge>> | null = null

// Loads every challenge once and shares the load; a failed load is forgotten so a retry asks again.
export function loadChallenges(): Promise<Record<string, Challenge>> {
  table ??= import('./python/index.ts').then(
    (module) => module.PYTHON_CHALLENGES,
    (error: unknown) => {
      table = null
      throw error
    },
  )
  return table
}

// Loads one challenge by id, and fails with a plain message for an id no challenge has.
export async function loadChallenge(id: string): Promise<Challenge> {
  const challenge = (await loadChallenges())[id]
  if (challenge === undefined) throw new Error(`No Python challenge with id ${id}.`)
  return challenge
}
