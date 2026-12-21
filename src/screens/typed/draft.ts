/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.0
 * Intent: Keeps the code a player is typing in a round across a reload of the page, so a result that came back from the run log never sits under an empty editor.
 * Decision: Version 1.0 (stage 6, Task 11): the screen audit found a reload emptying the editor while the round's last result still showed what that code got. One draft is kept, in the tab's session storage, under the round it belongs to (the run's seed, the room, the challenge's place in it and its id), so it never fills a different round and goes when the tab closes. It is only read back for a round that has a result, since a round with none has nothing to disagree with its starter code, and a first day played again from the start never meets an old draft. Session storage that refuses (private modes can throw) simply keeps nothing; the code is a convenience, never part of the run.
 */

/** Where the draft is kept in session storage. */
export const DRAFT_KEY = 'debug-dungeon:typed-draft'

/** A kept draft: the round it belongs to and its code. */
interface Draft {
  round: string
  code: string
}

// Gets the tab's session storage, or null when the browser refuses it.
function sessionStore(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

// Names a round for its draft: the run's seed, the room, the challenge's place in the room and its id.
export function draftRound(seed: string, roomId: string | null, index: number, challengeId: string): string {
  return `${seed}|${roomId ?? ''}|${index}|${challengeId}`
}

// Reads the draft kept for this round, or null when there is none, it belongs to another round, or storage refuses.
export function readDraft(round: string): string | null {
  try {
    const kept = JSON.parse(sessionStore()?.getItem(DRAFT_KEY) ?? 'null') as Partial<Draft> | null
    return kept !== null && kept.round === round && typeof kept.code === 'string' ? kept.code : null
  } catch {
    return null
  }
}

// Keeps this round's code as the one draft, in place of any other round's.
export function writeDraft(round: string, code: string): void {
  try {
    sessionStore()?.setItem(DRAFT_KEY, JSON.stringify({ round, code } satisfies Draft))
  } catch {
    // Storage that refuses keeps nothing; the round plays on.
  }
}
