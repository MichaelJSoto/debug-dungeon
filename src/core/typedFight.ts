/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.11
 * Intent: The rules of a typed round: which challenge the player is on, what a wrong answer costs, how many checks are left, hints, and the clean-code bonuses the fight earns.
 * Decision: Every function is pure and returns a new state, so the screens and the game flow can replay a fight in tests. A wrong answer costs one hit per attempt by default (TYPED_DAMAGE_RULE); the per-failed-test rule stays available as one setting if playtests call for it. Version 1.2 (stage 5): the rules read the words-free CHALLENGE_RULES table (tier, damage and check counts), never the full challenges, so the reducer that imports this file keeps the challenge words out of the first screen; behaviorText still takes a full challenge, which only the typed screen has. Version 1.3 (stage 5): behaviorText reads floor 3's three rules in the same plain words, the recursion rule naming its function from the challenge's own check. Version 1.4 (stage 5, Task 8): the fight counts its misses (every failed attempt, across all its challenges), and a miss costs missCost: the challenge's damage plus the bug's damageRise for each miss so far, so the Memory Leak charges 4, 5, 6 and a bug with no rise charges what it always did. The per-attempt rule charges missCost once; the per-failed-test rule charges it for each failed check. The rise comes from TYPED_BUGS in bugs.ts, which already sits beside BUGS in the first screen, so no words are added to it. Version 1.5 (stage 5, Task 9): duckAsked says whether the Rubber Duck was asked about the latest run; every new round result clears it, so asking twice about one run spends one duck. canAskDuck holds the rule for when asking is allowed, and askDuck marks it, never touching the clean-code bonuses. Version 1.6 (stage 5, Task 10 fix): askDuck also keeps duckCode, the code the asked-about run was sent with, beside duckAsked, so a reload that replays the ask shows the same note; every new round result clears both, and an ask with no code (from an older log) keeps none, so its note simply isn't shown. Version 1.7 (stage 5, Task 12 fix round 1): the Memory Leak's numbers were lowered for balance, so it now charges 4, 5, 6; the rules here are unchanged. Version 1.8 (stage 5 leftovers): the recursion rule reads "copies() uses recursion" rather than "calls itself", because the check now also passes recursion through the player's own helper functions, where a helper may do the calling. Version 1.9 (stage 6, Task 1): fullHintCost gives the full hint's price for a run from its difficulty and the rules marker it started with: free on Beginner under rules 2 or later, FULL_HINT_COST everywhere else, including any run started with no marker, so an older run log replays at the price it paid. Version 1.10 (stage 6, Task 6): the comprehension rule names its function the way the recursion rule does, "loud_parts() uses a comprehension", since the check now looks only in that function and the helpers it calls; a comprehension rule with no name still reads "Uses a comprehension". Version 1.11 (stage 6, Task 11 fix round 1): each round keeps hpLost, the HP it really took: a miss's cost, or the HP that was left when that was less, and none for a pass, so a timeout that takes the last HP says 4 HP when only 4 were left, not the full 5. It is worked out from the round, so a replayed log gives the same number, and the damage rules are unchanged.
 */
import { CHALLENGE_RULES } from '../challenges/rules.ts'
import type { ChallengeRules } from '../challenges/rules.ts'
import type { Challenge } from '../challenges/types.ts'
import type { RoundResult } from '../runner/types.ts'
import { TYPED_BUGS } from './bugs.ts'
import type { AnyBugId } from './bugs.ts'
import type { Room } from './floor.ts'
import type { Difficulty, FightBonuses } from './run.ts'

/** How a wrong answer is charged: one hit per attempt, or one hit per failed test. */
export type TypedDamageRule = 'perAttempt' | 'perFailedTest'

/** The rule the game uses. */
export const TYPED_DAMAGE_RULE: TypedDamageRule = 'perAttempt'

/** Bug Bounty the full hint costs on Student, and on any run started before the full hint was free on Beginner. */
export const FULL_HINT_COST = 10

/** The first rules version under which the full hint is free on Beginner. */
const FREE_HINT_RULES = 2

// Returns what the full hint costs on a run: nothing on Beginner when the run started under rules 2 or later, FULL_HINT_COST on Student and on any run whose start carried no rules.
export function fullHintCost(difficulty: Difficulty, rules: number | undefined): number {
  return difficulty === 'beginner' && rules !== undefined && rules >= FREE_HINT_RULES ? 0 : FULL_HINT_COST
}

/** How long a challenge can take, in milliseconds, and still earn the speed bonus. */
const FAST_LIMIT_MS = 60_000

/** Everything about a typed fight in progress. */
export interface TypedFightState {
  roomId: string
  speaker: AnyBugId | 'seniorDev'
  challengeIds: string[]
  index: number
  playerHp: number
  playerMaxHp: number
  /** Attempts on the current challenge. */
  attempts: number
  /** Hints opened on the current challenge. */
  hints: { syntax: boolean; full: boolean }
  /** Bonuses still earned across every challenge so far. */
  cleanSoFar: { noHints: boolean; firstTry: boolean; fast: boolean }
  challengeStartedAt: number
  last: RoundResult | null
  status: 'playing' | 'won' | 'lost'
  /** Failed attempts in the whole fight, across every challenge; the Memory Leak's miss cost rises with it. */
  misses: number
  /** Whether the Rubber Duck was asked about the latest run; each new round result clears it. */
  duckAsked: boolean
  /** The code the asked-about run was sent with, kept so the Duck's note can be shown again after a reload; cleared with duckAsked. */
  duckCode?: string
  /** The HP the latest round took: a miss's cost, or the HP that was left when that was less; none for a pass, and unset before any round. */
  hpLost?: number
}

// Looks up a challenge's rules by id and fails loudly if a room names one that does not exist.
function challengeFor(id: string): ChallengeRules {
  const challenge = CHALLENGE_RULES[id]
  if (challenge === undefined) throw new Error(`Unknown challenge id: ${id}`)
  return challenge
}

// Counts every value test and behavior check a challenge has.
function totalChecks(challenge: ChallengeRules): number {
  return challenge.tests + challenge.behaviors
}

// Starts a typed fight on a room's first challenge; a room with no bug is posed by the senior dev.
export function startTypedFight(room: Room, player: { hp: number; maxHp: number }, nowMs: number): TypedFightState {
  const challengeIds = [...(room.challengeIds ?? [])]
  if (challengeIds.length === 0) throw new Error(`Room ${room.id} has no typed challenges`)
  challengeIds.forEach(challengeFor)
  return {
    roomId: room.id,
    speaker: room.bugId ?? 'seniorDev',
    challengeIds,
    index: 0,
    playerHp: player.hp,
    playerMaxHp: player.maxHp,
    attempts: 0,
    hints: { syntax: false, full: false },
    cleanSoFar: { noHints: true, firstTry: true, fast: true },
    challengeStartedAt: nowMs,
    last: null,
    status: 'playing',
    misses: 0,
    duckAsked: false,
  }
}

// Returns how much each miss in this fight raises the next miss's cost: the speaker's damageRise, or 0 for a flat cost.
export function missRise(state: TypedFightState): number {
  return state.speaker === 'seniorDev' ? 0 : (TYPED_BUGS[state.speaker as keyof typeof TYPED_BUGS]?.damageRise ?? 0)
}

// Returns what the next miss costs: the current challenge's damage plus the speaker's damageRise for every miss so far in the fight.
export function missCost(state: TypedFightState): number {
  return challengeFor(state.challengeIds[state.index]).damageOnFail + missRise(state) * state.misses
}

// Returns the damage a result costs: none for a pass, one miss's cost for a round that never reached the tests, otherwise by the rule.
function damageFor(result: RoundResult, cost: number, rule: TypedDamageRule): number {
  if (result.status === 'passed') return 0
  if (result.status !== 'failed' || rule === 'perAttempt') return cost
  const failed = result.tests.filter((t) => !t.passed).length + result.behavior.filter((b) => !b.passed).length
  return cost * Math.max(1, failed)
}

// Applies one round's result: charges damage, or clears the challenge and moves on, and updates the clean-code bonuses.
export function applyRound(
  state: TypedFightState,
  result: RoundResult,
  nowMs: number,
  rule: TypedDamageRule = TYPED_DAMAGE_RULE,
): { state: TypedFightState; damage: number; cleared: boolean } {
  if (state.status !== 'playing') return { state, damage: 0, cleared: false }

  const attempts = state.attempts + 1
  const cleanSoFar = { ...state.cleanSoFar, firstTry: state.cleanSoFar.firstTry && attempts === 1 }

  if (result.status !== 'passed') {
    const damage = damageFor(result, missCost(state), rule)
    const playerHp = Math.max(0, state.playerHp - damage)
    const status = playerHp === 0 ? 'lost' : 'playing'
    return {
      state: { ...state, attempts, cleanSoFar, last: result, playerHp, status, misses: state.misses + 1, duckAsked: false, duckCode: undefined, hpLost: state.playerHp - playerHp },
      damage,
      cleared: false,
    }
  }

  cleanSoFar.fast = cleanSoFar.fast && nowMs - state.challengeStartedAt <= FAST_LIMIT_MS
  const isLast = state.index === state.challengeIds.length - 1
  if (isLast) {
    return { state: { ...state, attempts, cleanSoFar, last: result, status: 'won', duckAsked: false, duckCode: undefined, hpLost: 0 }, damage: 0, cleared: true }
  }
  return {
    state: {
      ...state,
      index: state.index + 1,
      attempts: 0,
      hints: { syntax: false, full: false },
      cleanSoFar,
      challengeStartedAt: nowMs,
      last: result,
      duckAsked: false,
      duckCode: undefined,
      hpLost: 0,
    },
    damage: 0,
    cleared: true,
  }
}

// Counts the checks still to pass: the current challenge's failing checks in its latest attempt (all of them before any attempt or after a round that never reached the tests), plus every check in later challenges.
export function checksLeft(state: TypedFightState): number {
  if (state.status === 'won') return 0
  const later = state.challengeIds.slice(state.index + 1).reduce((sum, id) => sum + totalChecks(challengeFor(id)), 0)
  const current = challengeFor(state.challengeIds[state.index])
  const last = state.attempts > 0 ? state.last : null
  if (last === null || last.status !== 'failed') return totalChecks(current) + later
  const failedTests = last.tests.length === 0 ? current.tests : last.tests.filter((t) => !t.passed).length
  const failedBehavior =
    last.behavior.length === 0 ? current.behaviors : last.behavior.filter((b) => !b.passed).length
  return failedTests + failedBehavior + later
}

// Opens a hint on the current challenge; only the full hint costs the no-hints bonus, since Beginner shows the syntax hint by itself.
export function useHint(state: TypedFightState, kind: 'syntax' | 'full'): TypedFightState {
  const hints = { ...state.hints, [kind]: true }
  const cleanSoFar = { ...state.cleanSoFar, noHints: state.cleanSoFar.noHints && kind !== 'full' }
  return { ...state, hints, cleanSoFar }
}

// Says whether the Rubber Duck can be asked now: the fight is on, the latest run on this challenge failed or stopped on an error (never a timeout or a blocked import, which have their own words), and it wasn't asked about yet.
export function canAskDuck(state: TypedFightState): boolean {
  const last = state.attempts > 0 ? state.last : null
  return state.status === 'playing' && !state.duckAsked && last !== null && (last.status === 'failed' || last.status === 'error')
}

// Marks the latest run as asked about and keeps the code it was sent with, if given; the clean-code bonuses stay as they are, since the Duck explains the mistake, not the answer.
export function askDuck(state: TypedFightState, code?: string): TypedFightState {
  return code === undefined ? { ...state, duckAsked: true } : { ...state, duckAsked: true, duckCode: code }
}

// Returns the clean-code bonuses the fight kept; each is true only if every challenge earned it.
export function typedBonuses(state: TypedFightState): FightBonuses {
  return { ...state.cleanSoFar }
}

// Says what a behavior rule asks for in plain words; a library, call, recursion or named comprehension rule names its functions from the challenge's own checks.
export function behaviorText(check: { kind: string }, challenge: Challenge): string {
  if (check.kind === 'usesLoop') return 'Uses a loop'
  if (check.kind === 'usesIf') return 'Uses an if'
  if (check.kind === 'usesTry') return 'Uses try'
  if (check.kind === 'noGlobal') return "Doesn't use global or nonlocal"
  if (check.kind === 'noLibraryCall') {
    const rule = challenge.behaviorChecks.find((c) => c.kind === 'noLibraryCall')
    return rule !== undefined && 'name' in rule ? `Doesn't call ${rule.name}()` : "Doesn't call the library shortcut"
  }
  if (check.kind === 'callsFunction') {
    const rule = challenge.behaviorChecks.find((c) => c.kind === 'callsFunction')
    return rule !== undefined && 'caller' in rule ? `${rule.caller}() calls ${rule.callee}()` : 'Calls the helper function'
  }
  if (check.kind === 'usesRecursion') {
    const rule = challenge.behaviorChecks.find((c) => c.kind === 'usesRecursion')
    return rule !== undefined && 'name' in rule ? `${rule.name}() uses recursion` : 'Uses recursion'
  }
  if (check.kind === 'usesComprehension') {
    const rule = challenge.behaviorChecks.find((c) => c.kind === 'usesComprehension')
    const name = rule?.kind === 'usesComprehension' ? rule.name : undefined
    return name === undefined ? 'Uses a comprehension' : `${name}() uses a comprehension`
  }
  if (check.kind === 'usesWith') return 'Uses a with block'
  return 'Follows the round\'s rule'
}
