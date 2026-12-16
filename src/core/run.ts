/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.2
 * Intent: Run state that lasts between fights: HP, Bug Bounty, the deck, the floor the run is on, floors cleared and proved tiers, plus the rules for rewards, rest, the heal between floors and banking.
 * Decision: Every function is pure and returns fresh objects, and percentages use integer math with Math.floor, so a run replays exactly from its seed with no float drift.
 */
import { makeCard } from './cards.ts'
import type { Card, CardId } from './cards.ts'

/** How forgiving the run is; Beginner banks more Bug Bounty. */
export type Difficulty = 'beginner' | 'student'

/** Everything about a run that carries from one fight to the next. */
export interface RunState {
  seed: string
  difficulty: Difficulty
  hp: number
  maxHp: number
  bounty: number
  deck: Card[]
  /** The floor the run is on: every run starts on floor 1, and a shuffled run goes down to floor 2 after the Logic Bomb. */
  floor: 1 | 2
  floorsCleared: number
  provedTiers: number[]
}

/** Which kind of fight a reward is for. */
export type FightKind = 'normal' | 'elite' | 'boss'

/** Clean-code bonuses earned in a fight. */
export interface FightBonuses {
  noHints: boolean
  firstTry: boolean
  fast: boolean
}

const START_HP = 40
const REST_HEAL_PERCENT = 30
/** The share of max HP the walk down between floors heals. */
export const BETWEEN_FLOORS_HEAL_PERCENT = 30
const BASE_REWARD = 10
const BONUS_REWARD = 5
const REWARD_MULTIPLIER: Record<FightKind, number> = { normal: 1, elite: 2, boss: 3 }
/** The share of Bug Bounty banked at the end of a run, before floors: half on Beginner, a quarter on Student. */
export const BANK_BASE_PERCENT: Record<Difficulty, number> = { student: 25, beginner: 50 }
/** The extra share banked for each floor cleared. */
export const BANK_PERCENT_PER_FLOOR = 10

/** The starter deck in order; position becomes the card uid. */
const STARTER_DECK: CardId[] = [
  'print', 'print', 'print', 'assign', 'assign', 'if', 'for', 'tryExcept', 'squash', 'break',
]

// Builds a fresh run at full HP with no Bug Bounty and the starter deck (uids starter-0 to starter-9).
export function newRun(seed: string, difficulty: Difficulty): RunState {
  const deck = STARTER_DECK.map((id, i) =>
    id === 'if'
      ? makeCard(id, `starter-${i}`, { condition: { subject: 'bug.hp', op: '<', value: 10 } })
      : makeCard(id, `starter-${i}`),
  )
  return { seed, difficulty, hp: START_HP, maxHp: START_HP, bounty: 0, deck, floor: 1, floorsCleared: 0, provedTiers: [] }
}

// Returns the Bug Bounty a won fight pays: base times the kind multiplier, plus bonuses on elite and boss fights only.
export function fightReward(kind: FightKind, bonuses: FightBonuses): number {
  const base = BASE_REWARD * REWARD_MULTIPLIER[kind]
  if (kind === 'normal') return base
  const earned = [bonuses.noHints, bonuses.firstTry, bonuses.fast].filter(Boolean).length
  return base + BONUS_REWARD * earned
}

// Returns a new run healed by a percent of max HP (rounded down), never above max.
function heal(run: RunState, percent: number): RunState {
  const amount = Math.floor((run.maxHp * percent) / 100)
  return { ...run, hp: Math.min(run.maxHp, run.hp + amount) }
}

// Returns a new run healed by 30% of max HP (rounded down), never above max.
export function rest(run: RunState): RunState {
  return heal(run, REST_HEAL_PERCENT)
}

// Returns a new run healed for the walk down between floors: 30% of max HP (rounded down), never above max.
export function healBetweenFloors(run: RunState): RunState {
  return heal(run, BETWEEN_FLOORS_HEAL_PERCENT)
}

// Returns the Bug Bounty banked when the run ends: the difficulty's base percent plus 10% per floor cleared, rounded down.
export function bankOnEnd(run: RunState): number {
  const percent = BANK_BASE_PERCENT[run.difficulty] + BANK_PERCENT_PER_FLOOR * run.floorsCleared
  return Math.floor((run.bounty * percent) / 100)
}

// Returns a new run whose proved tiers include the given tiers, with no duplicates, sorted ascending.
export function proveTiers(run: RunState, tiers: number[]): RunState {
  const merged = [...new Set([...run.provedTiers, ...tiers])].sort((a, b) => a - b)
  return { ...run, provedTiers: merged }
}
