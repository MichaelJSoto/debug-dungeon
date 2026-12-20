/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.4
 * Intent: Card rewards after a fight and the shop's deck changes: buy a card, upgrade a card, remove a card. Floor 2 rewards and its shop also offer the three floor 2 cards, and floor 3 adds its three cards on top.
 * Decision: Prices and the reward pool are data at the top of the file so balance changes are edits, not code. Floor 2 draws from the floor 1 pool with the three new cards added at the end, and floor 1 shuffles exactly the pool it always did, so floor 1 offers stay the same for the same seed and old run logs still replay. Shop actions return a new run or the reason they refused, and never change the run they are given. The tutorial's rewards are fixed so every new player gets the guard card before the Null Pointer Beetle. Version 1.3 (stage 5): floor 3 draws from the floor 2 pool with its three cards appended at the end, and floors 1 and 2 shuffle exactly the pools they always did, so their offers stay byte for byte the same for the same seed. All three floor 3 cards have an upgrade. Version 1.4 (stage 5, Task 9): every shop sells the Rubber Duck (DUCK_PRICE, 15 Bug Bounty) up to MAX_DUCKS (3) carried; a full desk is refused with desk_full before Bug Bounty is checked, since the shop shows that note in place of Buy whatever the player holds.
 */
import { makeCard, upgradedCopy } from './cards.ts'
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

/** The cards only floor 2 rewards and the floor 2 shop add to the pool, one per new concept tier. */
export const FLOOR_2_CARDS: readonly PoolEntry[] = [{ id: 'forHits' }, { id: 'defStrike' }, { id: 'raiseInterrupt' }]

/** The cards only floor 3 rewards and the floor 3 shop add, after the floor 2 cards: the tier 7 with, recursion and comprehension cards. */
export const FLOOR_3_CARDS: readonly PoolEntry[] = [{ id: 'withOpen' }, { id: 'fall' }, { id: 'sumHand' }]

/** Cards offered in a reward. */
export const OFFER_COUNT = 3

/** Shop prices in Bug Bounty. */
export const SHOP_PRICES = { card: 20, upgrade: 30, remove: 25 } as const

/** What a Rubber Duck costs in the shop, in Bug Bounty. */
export const DUCK_PRICE = 15

/** The most Rubber Ducks a run can carry. */
export const MAX_DUCKS = 3

/** The fixed offers after each tutorial fight, in the order shown. */
const TUTORIAL_OFFERS: Record<string, readonly PoolEntry[]> = {
  'tut-moth': [{ id: 'if', condition: { subject: 'x', op: 'is not None' } }, { id: 'print' }, { id: 'for' }],
  'tut-beetle': [{ id: 'tryExcept' }, { id: 'print' }, { id: 'assign' }],
}

/** Why the shop refused. */
export type ShopRefusal = 'not_enough_bounty' | 'not_in_deck' | 'not_upgradeable' | 'last_card' | 'desk_full'

/** The answer to every shop action. */
export type ShopResult = { ok: true; run: RunState } | { ok: false; reason: ShopRefusal }

/** Cards that have an upgrade. */
const UPGRADEABLE: readonly CardId[] = ['print', 'for', 'tryExcept', 'forHits', 'defStrike', 'withOpen', 'fall', 'sumHand']

// Builds the cards for a list of pool entries, numbering their uids for the room.
function cardsFor(entries: readonly PoolEntry[], roomId: string): Card[] {
  return entries.map((e, n) => makeCard(e.id, `reward-${roomId}-${n}`, e.condition ? { condition: e.condition } : {}))
}

/** Three different cards from the floor's pool, picked with the room's own random stream; floor 2 adds the floor 2 cards, and floor 3 adds its own after those. */
export function rewardOffers(rng: Rng, roomId: string, floor: 1 | 2 | 3 = 1): Card[] {
  const pool = floor === 3 ? [...CARD_POOL, ...FLOOR_2_CARDS, ...FLOOR_3_CARDS] : floor === 2 ? [...CARD_POOL, ...FLOOR_2_CARDS] : CARD_POOL
  return cardsFor(rng.shuffle(pool).slice(0, OFFER_COUNT), roomId)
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
    deck: run.deck.map((c) => (c.uid === uid && upgradeable([c]).length === 1 ? upgradedCopy(c) : structuredClone(c))),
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

/** Buys a Rubber Duck for DUCK_PRICE; a run already carrying MAX_DUCKS is refused with desk_full. */
export function buyDuck(run: RunState): ShopResult {
  if (run.ducks >= MAX_DUCKS) return { ok: false, reason: 'desk_full' }
  if (run.bounty < DUCK_PRICE) return { ok: false, reason: 'not_enough_bounty' }
  return { ok: true, run: { ...run, bounty: run.bounty - DUCK_PRICE, ducks: run.ducks + 1 } }
}
