/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.1
 * Intent: The permanent perks a player can buy in The Repo: their ids, names, words and prices, the numbers they change, the two notes about buying, and the rule for buying one with banked Bug Bounty.
 * Decision: The ids live in core, apart from the save, so the save can check a stored perk against PERK_IDS without knowing what any perk does. Prices and amounts are data here so balance changes are data edits. Buying is a pure function on the save that refuses while a run is saved for Continue (spec call 13), because the run log only replays while the bank is what it was when the run started; a run records its perks when it starts, so what the save owns later never changes a saved run. This file only imports the SaveData type, so the save can import PERK_IDS with no runtime import cycle.
 */
import type { SaveData } from './save.ts'

/** The id of one permanent perk. */
export type PerkId = 'extraRam' | 'warmCache' | 'cleanBuild' | 'linter'

/** Every perk id, in the order The Repo lists them. */
export const PERK_IDS: readonly PerkId[] = Object.freeze(['extraRam', 'warmCache', 'cleanBuild', 'linter'])

/** One perk as The Repo shows it: its name, what it does in words, and its price in banked Bug Bounty. */
export interface PerkDef {
  name: string
  text: string
  price: number
}

/** The four perks of Stage 4, with the spec's names, words and prices. */
export const PERKS: Record<PerkId, PerkDef> = {
  extraRam: { name: 'Extra RAM', text: 'Start every run with 5 more max HP.', price: 60 },
  warmCache: { name: 'Warm cache', text: 'Start every run with 15 Bug Bounty.', price: 50 },
  cleanBuild: { name: 'Clean build', text: 'One starter print card starts upgraded.', price: 70 },
  linter: { name: 'Linter', text: "See each bug's next two moves, not just the next one.", price: 80 },
}

/** The max HP Extra RAM adds to every run. */
export const EXTRA_RAM_HP = 5
/** The Bug Bounty Warm cache starts every run with; it is never banked. */
export const WARM_CACHE_BOUNTY = 15
/** How many of a bug's moves the Linter shows. */
export const LINTER_MOVES = 2

/** The note when a perk costs more than the bank holds. */
export const PERK_SHORT_NOTE = 'Not enough banked Bug Bounty yet. Every run banks some, win or lose.'
/** The note while a run is saved for Continue: perks are bought only between runs. */
export const PERKS_AFTER_RUN_NOTE = 'Finish this run first. Perks start with your next run.'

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
  const price = PERKS[perk].price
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
