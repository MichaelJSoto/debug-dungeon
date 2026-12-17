/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.0
 * Intent: What The Repo says about its perks: each perk's name and what it does in words, the shelf as The Repo shows it (words with price), and the two notes about buying.
 * Decision: Kept out of src/core so the first screen, which loads the buying rule through the game flow, never downloads these words; only The Repo's lazy part imports this file. Prices stay in core beside the rule that charges them, and PERKS joins the two so the shelf reads one record per perk. The wording is the spec's, with no dashes.
 */
import { PERK_IDS, PERK_PRICES } from '../core/perks.ts'
import type { PerkId } from '../core/perks.ts'

/** A perk's name and what it does, in words. */
export interface PerkWords {
  name: string
  text: string
}

/** One perk as The Repo's shelf shows it: its name, its words and its price in banked Bug Bounty. */
export interface PerkDef extends PerkWords {
  price: number
}

/** The four perks' names and words, from the spec. */
export const PERK_WORDS: Record<PerkId, PerkWords> = {
  extraRam: { name: 'Extra RAM', text: 'Start every run with 5 more max HP.' },
  warmCache: { name: 'Warm cache', text: 'Start every run with 15 Bug Bounty.' },
  cleanBuild: { name: 'Clean build', text: 'One starter print card starts upgraded.' },
  linter: { name: 'Linter', text: "See each bug's next two moves, not just the next one." },
}

/** The shelf: each perk's words with its price, in The Repo's order. */
export const PERKS: Record<PerkId, PerkDef> = Object.fromEntries(
  PERK_IDS.map((id) => [id, { ...PERK_WORDS[id], price: PERK_PRICES[id] }]),
) as Record<PerkId, PerkDef>

/** The note when a perk costs more than the bank holds. */
export const PERK_SHORT_NOTE = 'Not enough banked Bug Bounty yet. Every run banks some, win or lose.'
/** The note while a run is saved for Continue: perks are bought only between runs. */
export const PERKS_AFTER_RUN_NOTE = 'Finish this run first. Perks start with your next run.'
