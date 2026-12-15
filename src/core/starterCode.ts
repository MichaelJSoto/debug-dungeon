/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Gives the code a typed round's editor starts with, so the player begins at the first line they need to write.
 * Decision: A function round copies the def line from the reference answer, so the name and parameters always match what the tests call; a printed-output round starts empty because any first line would give part of the answer away.
 */
import type { Challenge } from '../challenges/types.ts'

// Returns the editor's starting code: the def line and an indented empty line for a function round, or an empty string for a printed-output round.
export function starterCode(challenge: Challenge): string {
  if (challenge.entry.kind !== 'function') return ''
  const defLine = challenge.reference.split('\n').find((line) => line.startsWith('def '))
  return defLine === undefined ? '' : `${defLine}\n    `
}
