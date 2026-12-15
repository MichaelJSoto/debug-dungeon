/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Card rewards after a fight and the shop's deck changes: buy a card, upgrade a card, remove a card.
 * Decision: Prices and the reward pool are data at the top of the file so balance changes are edits, not code. Shop actions return a new run or the reason they refused, and never change the run they are given. The tutorial's rewards are fixed so every new player gets the guard card before the Null Pointer Beetle.
 */
import { makeCard } from './cards.ts'
import type { Card, CardId, Condition } from './cards.ts'
import type { Rng } from './rng.ts'
import type { RunState } from './run.ts'

/** One kind of card a reward or the shop can offer. */
export interface PoolEntry {
  id: CardId
  condition?: Condition
}

/** Every card a reward or the shop can offer; each if condition counts as its own card. */
export const CARD_POOL: readonly PoolEntry[] = [
  { id: 'print' },
  { id: 'assign' },
  { id: 'if', condition: { subject: 'x', op: 'is not None' } },
  { id: 'if', condition: { subject: 'moth.laps', op: '>', value: 2 } },
  { id: 'if', condition: { subject: 'bug.hp', op: '<', value: 10 } },
  { id: 'for' },
  { id: 'tryExcept' },
  { id: 'break' },
  { id: 'squash' },
]

/** Cards offered in a reward. */
export const OFFER_COUNT = 3

/** Shop prices in Bug Bounty. */
export const SHOP_PRICES = { card: 20, upgrade: 30, remove: 25 } as const

/** The fixed offers after each tutorial fight, in the order shown. */
const TUTORIAL_OFFERS: Record<string, readonly PoolEntry[]> = {
  'tut-moth': [{ id: 'if', condition: { subject: 'x', op: 'is not None' } }, { id: 'print' }, { id: 'for' }],
  'tut-beetle': [{ id: 'tryExcept' }, { id: 'print' }, { id: 'assign' }],
}

/** Why the shop refused. */
export type ShopRefusal = 'not_enough_bounty' | 'not_in_deck' | 'not_upgradeable' | 'last_card'

/** The answer to every shop action. */
export type ShopResult = { ok: true; run: RunState } | { ok: false; reason: ShopRefusal }

/** Cards that have an upgrade. */
const UPGRADEABLE: readonly CardId[] = ['print', 'for', 'tryExcept']

// Builds the cards for a list of pool entries, numbering their uids for the room.
function cardsFor(entries: readonly PoolEntry[], roomId: string): Card[] {
  return entries.map((e, n) => makeCard(e.id, `reward-${roomId}-${n}`, e.condition ? { condition: e.condition } : {}))
}

/** Three different cards from the pool, picked with the room's own random stream. */
export function rewardOffers(rng: Rng, roomId: string): Card[] {
  return cardsFor(rng.shuffle(CARD_POOL).slice(0, OFFER_COUNT), roomId)
}

/** The fixed offers after a tutorial fight, or none for a room without them. */
export function tutorialOffers(roomId: string): Card[] {
  return cardsFor(TUTORIAL_OFFERS[roomId] ?? [], roomId)
}

/** The cards in a deck that can still be upgraded, in deck order. */
export function upgradeable(deck: readonly Card[]): Card[] {
  return deck.filter((c) => !c.upgraded && UPGRADEABLE.includes(c.id))
}

/** A new run with the card added, for free (a reward). */
export function addCard(run: RunState, card: Card): RunState {
  return { ...run, deck: [...run.deck.map((c) => structuredClone(c)), structuredClone(card)] }
}

/** A new run with one card upgraded, for free (a reward); an unknown or non-upgradeable uid changes nothing. */
export function applyUpgrade(run: RunState, uid: string): RunState {
  return {
    ...run,
    deck: run.deck.map((c) =>
      c.uid === uid && upgradeable([c]).length === 1 ? makeCard(c.id, c.uid, { upgraded: true, condition: c.condition }) : structuredClone(c),
    ),
  }
}

/** Buys a card for SHOP_PRICES.card. */
export function buyCard(run: RunState, card: Card): ShopResult {
  if (run.bounty < SHOP_PRICES.card) return { ok: false, reason: 'not_enough_bounty' }
  return { ok: true, run: { ...addCard(run, card), bounty: run.bounty - SHOP_PRICES.card } }
}

/** Upgrades a deck card for SHOP_PRICES.upgrade. */
export function upgradeCard(run: RunState, uid: string): ShopResult {
  const card = run.deck.find((c) => c.uid === uid)
  if (!card) return { ok: false, reason: 'not_in_deck' }
  if (upgradeable([card]).length === 0) return { ok: false, reason: 'not_upgradeable' }
  if (run.bounty < SHOP_PRICES.upgrade) return { ok: false, reason: 'not_enough_bounty' }
  return { ok: true, run: { ...applyUpgrade(run, uid), bounty: run.bounty - SHOP_PRICES.upgrade } }
}

/** Removes a deck card for SHOP_PRICES.remove; the last card always stays. */
export function removeCard(run: RunState, uid: string): ShopResult {
  if (!run.deck.some((c) => c.uid === uid)) return { ok: false, reason: 'not_in_deck' }
  if (run.deck.length <= 1) return { ok: false, reason: 'last_card' }
  if (run.bounty < SHOP_PRICES.remove) return { ok: false, reason: 'not_enough_bounty' }
  return {
    ok: true,
    run: { ...run, bounty: run.bounty - SHOP_PRICES.remove, deck: run.deck.filter((c) => c.uid !== uid).map((c) => structuredClone(c)) },
  }
}
