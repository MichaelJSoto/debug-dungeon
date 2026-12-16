/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.2
 * Intent: The permanent perks a player can buy in The Repo: their ids and prices, the numbers they change, and the rule for buying one with banked Bug Bounty.
 * Decision: The ids live in core, apart from the save, so the save can check a stored perk against PERK_IDS without knowing what any perk does. Prices and amounts are data here so balance changes are data edits. A perk's name and words, and the two notes about buying, live in src/content/perkWords.ts, which only The Repo loads, so the first screen never downloads them; the rules here need only the price. Buying is a pure function on the save that refuses while a run is saved for Continue (spec call 13), because the run log only replays while the bank is what it was when the run started; a run records its perks when it starts, so what the save owns later never changes a saved run. This file only imports the SaveData type, so the save can import PERK_IDS with no runtime import cycle.
 */
import type { SaveData } from './save.ts'

/** The id of one permanent perk. */
export type PerkId = 'extraRam' | 'warmCache' | 'cleanBuild' | 'linter'

/** Every perk id, in the order The Repo lists them. */
export const PERK_IDS: readonly PerkId[] = Object.freeze(['extraRam', 'warmCache', 'cleanBuild', 'linter'])

/** Each perk's price in banked Bug Bounty, from the spec. */
export const PERK_PRICES: Record<PerkId, number> = { extraRam: 60, warmCache: 50, cleanBuild: 70, linter: 80 }

/** The max HP Extra RAM adds to every run. */
export const EXTRA_RAM_HP = 5
/** The Bug Bounty Warm cache starts every run with; it is never banked. */
export const WARM_CACHE_BOUNTY = 15
/** How many of a bug's moves the Linter shows. */
export const LINTER_MOVES = 2

/** Why a perk can't be bought. */
export type PerkRefusal = 'not_enough_bounty' | 'owned' | 'run_in_progress'

// Tells whether a value is one of the perk ids.
export function isPerkId(value: unknown): value is PerkId {
  return typeof value === 'string' && (PERK_IDS as readonly string[]).includes(value)
}

// Keeps only known perk ids, once each, in The Repo's order, so the same perks always give the same run.
export function cleanPerks(perks: readonly unknown[]): PerkId[] {
  return PERK_IDS.filter((id) => perks.includes(id))
}

// Buys a perk with banked Bug Bounty: refused while a run is saved, when it is owned already, or when the bank is short; otherwise a new save with the price taken off and the perk added.
export function buyPerk(save: SaveData, perk: PerkId, runSaved: boolean): { ok: true; save: SaveData } | { ok: false; reason: PerkRefusal } {
  if (runSaved) return { ok: false, reason: 'run_in_progress' }
  if (save.perks.includes(perk)) return { ok: false, reason: 'owned' }
  const price = PERK_PRICES[perk]
  if (save.bankedBounty < price) return { ok: false, reason: 'not_enough_bounty' }
  return {
    ok: true,
    save: {
      ...save,
      provedTiers: [...save.provedTiers],
      bankedBounty: save.bankedBounty - price,
      perks: cleanPerks([...save.perks, perk]),
      settings: { ...save.settings },
    },
  }
}
