/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.8
 * Intent: Run state that lasts between fights: HP, Bug Bounty, the deck, the floor the run is on, floors cleared, proved tiers, the perks it started with and whether a typed room was passed, plus the rules for rewards, rest, the heal between floors and banking.
 * Decision: Every function is pure and returns fresh objects, and percentages use integer math with Math.floor, so a run replays exactly from its seed with no float drift. A run's perks are passed in when it starts and kept on it, so the run never reads the save; with none passed it is exactly the run from before The Repo, so old run logs replay unchanged. Warm cache's starting Bug Bounty is kept as startBounty and left out of the bank (spec call 15), so the bank is about what the run earned. Version 1.5 (stage 5, Task 8): a shuffled run is three floors long, so floor can be 3, and a run that clears all three banks its base plus 30%. Version 1.6 (stage 5, Task 9): a run carries its Rubber Ducks (ducks). Every run starts with none (the game flow gives the tutorial its free one), they are lost when the run ends, and bankOnEnd never counts them, so they never touch the save; an old run log has no ducks in it because newRun builds them, so it replays with the same count every time. Version 1.7 (stage 6, Task 1): a run keeps fullHintCost, the full hint's price, fixed when it starts from its difficulty and the rules marker its start carried, so the price never changes mid-run and a replay of an older log, which has no marker, charges the 10 it paid. Version 1.8 (stage 6, Task 11): BONUS_REWARD is exported, so the typed screen names the no-hints bonus by its real size; its value is unchanged.
 */
import { makeCard } from './cards.ts'
import type { Card, CardId } from './cards.ts'
import { EXTRA_RAM_HP, WARM_CACHE_BOUNTY, cleanPerks } from './perks.ts'
import type { PerkId } from './perks.ts'
import { fullHintCost } from './typedFight.ts'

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
  /** The floor the run is on: every run starts on floor 1, and a shuffled run goes down to floor 2 after the Logic Bomb and to floor 3 after the Hydra. */
  floor: 1 | 2 | 3
  floorsCleared: number
  provedTiers: number[]
  /** The perks the run started with, in The Repo's order; the tutorial and runs from before The Repo have none. */
  perks: PerkId[]
  /** The Bug Bounty the run started with (Warm cache's), which is never banked. */
  startBounty: number
  /** Whether a typed room was passed on this run (only offered in a browser that can't run Python), so a passed first day proves nothing. */
  passedTyped: boolean
  /** Rubber Ducks the run carries (at most MAX_DUCKS in rewards.ts): bought in the shop, one free in the tutorial, lost when the run ends. */
  ducks: number
  /** Bug Bounty the full hint costs on this run, fixed when it starts: 0 on Beginner under today's rules, 10 otherwise. */
  fullHintCost: number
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
/** What each clean-code bonus adds to an elite or boss fight's pay. */
export const BONUS_REWARD = 5
const REWARD_MULTIPLIER: Record<FightKind, number> = { normal: 1, elite: 2, boss: 3 }
/** The share of Bug Bounty banked at the end of a run, before floors: half on Beginner, a quarter on Student. */
export const BANK_BASE_PERCENT: Record<Difficulty, number> = { student: 25, beginner: 50 }
/** The extra share banked for each floor cleared. */
export const BANK_PERCENT_PER_FLOOR = 10

/** The starter deck in order; position becomes the card uid. */
const STARTER_DECK: CardId[] = [
  'print', 'print', 'print', 'assign', 'assign', 'if', 'for', 'tryExcept', 'squash', 'break',
]

// Builds a fresh run at full HP with the starter deck (uids starter-0 to starter-9) and no ducks, changed by its perks: Extra RAM adds 5 max HP, Warm cache starts it with 15 Bug Bounty, Clean build upgrades the first starter print; the rules marker sets the full hint's price.
export function newRun(seed: string, difficulty: Difficulty, perks: readonly PerkId[] = [], rules?: number): RunState {
  const owned = cleanPerks(perks)
  const has = (perk: PerkId) => owned.includes(perk)
  const firstPrint = STARTER_DECK.indexOf('print')
  const deck = STARTER_DECK.map((id, i) =>
    id === 'if'
      ? makeCard(id, `starter-${i}`, { condition: { subject: 'bug.hp', op: '<', value: 10 } })
      : makeCard(id, `starter-${i}`, { upgraded: i === firstPrint && has('cleanBuild') }),
  )
  const maxHp = START_HP + (has('extraRam') ? EXTRA_RAM_HP : 0)
  const bounty = has('warmCache') ? WARM_CACHE_BOUNTY : 0
  return { seed, difficulty, hp: maxHp, maxHp, bounty, deck, floor: 1, floorsCleared: 0, provedTiers: [], perks: owned, startBounty: bounty, passedTyped: false, ducks: 0, fullHintCost: fullHintCost(difficulty, rules) }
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

// Returns the Bug Bounty banked when the run ends: the difficulty's base percent plus 10% per floor cleared of what the run earned past its starting Bug Bounty, rounded down.
export function bankOnEnd(run: RunState): number {
  const percent = BANK_BASE_PERCENT[run.difficulty] + BANK_PERCENT_PER_FLOOR * run.floorsCleared
  return Math.floor((Math.max(0, run.bounty - run.startBounty) * percent) / 100)
}

// Returns a new run whose proved tiers include the given tiers, with no duplicates, sorted ascending.
export function proveTiers(run: RunState, tiers: number[]): RunState {
  const merged = [...new Set([...run.provedTiers, ...tiers])].sort((a, b) => a - b)
  return { ...run, provedTiers: merged }
}
