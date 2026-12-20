/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: The words the screens between rooms share: any bug's name, the concept tier names, bonus lines, a list joined with "and", and the banking percent said out loud, with the note that Warm cache's starting Bug Bounty isn't banked.
 * Decision: Kept apart from the screens so the report, reward, shop, rest and run end all say the same thing the same way, and the wording can be checked in one place against the voice rules (no dashes, no mocking, plain words). The bank line names Warm cache in words here rather than importing The Repo's perk words, which would pull every perk's words into the first screen; a screen test checks the name matches The Repo's. Version 1.3 (stage 5): floor 3's tier 7 (recursion, comprehensions and with) is named Deeper, as the game design's concept table names it, so a report never says Tier 7.
 */
import { BUGS, TYPED_BUGS } from '../../core/bugs.ts'
import type { AnyBugId } from '../../core/bugs.ts'
import type { Difficulty, FightBonuses, RunState } from '../../core/run.ts'
import { BANK_BASE_PERCENT, BANK_PERCENT_PER_FLOOR } from '../../core/run.ts'

/** The concept tiers by number: floor 1's 1 basics, 2 decisions, 3 loops, floor 2's 4 lists, 5 functions, 6 errors, and floor 3's 7 deeper. */
export const TIER_NAMES: Record<number, string> = { 1: 'Basics', 2: 'Decisions', 3: 'Loops', 4: 'Lists', 5: 'Functions', 6: 'Errors', 7: 'Deeper' }

/** How each paid bonus reads on the bug report. */
export const BONUS_WORDS: Record<keyof FightBonuses, string> = { noHints: '+5 no hints', firstTry: '+5 first try', fast: '+5 speed bonus' }

/** Difficulty names as the title screen shows them. */
const DIFFICULTY_NAMES: Record<Difficulty, string> = { beginner: 'Beginner', student: 'Student' }

// Gives any bug's name, card fight or typed.
export function bugName(id: AnyBugId): string {
  return id in BUGS ? BUGS[id as keyof typeof BUGS].name : TYPED_BUGS[id as keyof typeof TYPED_BUGS].name
}

// Joins words the way a person says a list: "A", "A and B", "A, B and C".
export function listInWords(items: readonly string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

// Names the concept tiers in a list, in order.
export function tiersInWords(tiers: readonly number[]): string {
  return listInWords([...tiers].sort((a, b) => a - b).map((t) => TIER_NAMES[t] ?? `Tier ${t}`))
}

// Says how much of a run's Bug Bounty was banked and why: the difficulty's share plus the share for floors cleared, and that Warm cache's starting Bug Bounty stays out of the bank.
export function bankedInWords(run: RunState, banked: number): string {
  const base = `${BANK_BASE_PERCENT[run.difficulty]}% on ${DIFFICULTY_NAMES[run.difficulty]}`
  const floors = run.floorsCleared
  const extra = floors === 1 ? `${BANK_PERCENT_PER_FLOOR}% for the floor you cleared` : `${BANK_PERCENT_PER_FLOOR * floors}% for ${floors} floors cleared`
  const line = floors === 0 ? `You banked ${banked} Bug Bounty: ${base}.` : `You banked ${banked} Bug Bounty: ${base}, plus ${extra}.`
  if (run.startBounty <= 0) return line
  return `${line} The ${run.startBounty} Bug Bounty you started with from Warm cache isn't banked.`
}
