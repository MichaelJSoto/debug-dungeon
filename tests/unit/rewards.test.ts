/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: Checks the card rewards after a fight and everything the shop can do to a deck, and that only floor 2 offers the three floor 2 cards.
 * Decision: Every shop action returns a new run and a reason when it refuses, so the shop screen can show the reason in words and never has to guess. Version 1.2 (stage 5): floor 1 and floor 2 offers are checked against offers recorded from 0c9b1a8 (the deployed stage 4 build), so adding floor 3 can't move them, and floor 3 offers can hold each of its three cards. Version 1.3 (stage 5, Task 9): the shop sells the Rubber Duck for 15 Bug Bounty, and a run carrying three is refused with desk_full before Bug Bounty is checked.
 */
import { expect, test } from 'vitest'
import { makeCard } from '../../src/core/cards.ts'
import { createRng } from '../../src/core/rng.ts'
import { newRun } from '../../src/core/run.ts'
import type { RunState } from '../../src/core/run.ts'
import {
  CARD_POOL,
  DUCK_PRICE,
  FLOOR_3_CARDS,
  MAX_DUCKS,
  SHOP_PRICES,
  addCard,
  applyUpgrade,
  buyCard,
  buyDuck,
  removeCard,
  rewardOffers,
  tutorialOffers,
  upgradeCard,
  upgradeable,
} from '../../src/core/rewards.ts'

// Builds a fresh run with the given Bug Bounty.
function runWith(bounty: number): RunState {
  return { ...newRun('shop', 'beginner'), bounty }
}

// Checks a reward offers 3 different cards and the same 3 for the same seed and room.
test('rewardOffers gives 3 distinct cards and the same 3 for the same seed and room', () => {
  const a = rewardOffers(createRng('seed').fork('room:r1'), 'r1')
  const b = rewardOffers(createRng('seed').fork('room:r1'), 'r1')
  expect(a).toHaveLength(3)
  expect(a).toEqual(b)
  const keys = a.map((c) => `${c.id}:${JSON.stringify(c.condition ?? null)}`)
  expect(new Set(keys).size).toBe(3)
  expect(a.map((c) => c.uid)).toEqual(['reward-r1-0', 'reward-r1-1', 'reward-r1-2'])
})

// Checks the tutorial moth fight offers if x is not None first, ready for the beetle next.
test('tutorial moth offers if x is not None first', () => {
  const offers = tutorialOffers('tut-moth')
  expect(offers[0]).toMatchObject({ id: 'if', condition: { subject: 'x', op: 'is not None' } })
  expect(offers.map((c) => c.id)).toEqual(['if', 'print', 'for'])
})

// Checks a shop purchase with too little Bug Bounty fails and changes nothing.
test('buyCard with 19 Bug Bounty fails with not_enough_bounty and changes nothing', () => {
  const run = runWith(19)
  const result = buyCard(run, makeCard('print', 'shop-0'))
  expect(result).toEqual({ ok: false, reason: 'not_enough_bounty' })
  expect(run.deck).toHaveLength(10)
})

// Checks a purchase with exactly enough adds the card and spends it all.
test('buyCard with 20 adds the card and leaves 0', () => {
  const result = buyCard(runWith(SHOP_PRICES.card), makeCard('print', 'shop-0'))
  if (!result.ok) throw new Error(result.reason)
  expect(result.run.bounty).toBe(0)
  expect(result.run.deck.map((c) => c.uid)).toContain('shop-0')
})

// Checks removing a card costs 25 and takes it out of the deck.
test('removeCard costs 25 and takes the card out', () => {
  const result = removeCard(runWith(30), 'starter-0')
  if (!result.ok) throw new Error(result.reason)
  expect(result.run.bounty).toBe(5)
  expect(result.run.deck.map((c) => c.uid)).not.toContain('starter-0')
})

// Checks the shop refuses to remove the last card in a deck.
test('removeCard refuses the last card', () => {
  const run = { ...runWith(100), deck: [makeCard('print', 'only')] }
  expect(removeCard(run, 'only')).toEqual({ ok: false, reason: 'last_card' })
})

// Checks a card that has no upgrade is refused.
test('upgradeCard refuses squash with not_upgradeable', () => {
  expect(upgradeCard(runWith(100), 'starter-8')).toEqual({ ok: false, reason: 'not_upgradeable' })
})

// Checks an upgrade costs 30 and changes the card's values.
test('upgradeCard costs 30 and makes print deal 4', () => {
  const result = upgradeCard(runWith(30), 'starter-0')
  if (!result.ok) throw new Error(result.reason)
  expect(result.run.bounty).toBe(0)
  expect(result.run.deck.find((c) => c.uid === 'starter-0')).toMatchObject({ upgraded: true, damage: 4 })
})

// Checks an unknown uid is refused.
test('removeCard and upgradeCard refuse a card that is not in the deck', () => {
  expect(removeCard(runWith(100), 'nope')).toEqual({ ok: false, reason: 'not_in_deck' })
  expect(upgradeCard(runWith(100), 'nope')).toEqual({ ok: false, reason: 'not_in_deck' })
})

// Checks only unupgraded print, for and try cards can be upgraded.
test('upgradeable lists only unupgraded print, for and tryExcept', () => {
  const deck = [...newRun('u', 'beginner').deck, makeCard('print', 'up', { upgraded: true })]
  expect(upgradeable(deck).map((c) => c.uid)).toEqual(['starter-0', 'starter-1', 'starter-2', 'starter-6', 'starter-7'])
})

// Checks the free reward versions add a card or an upgrade without spending.
test('addCard and applyUpgrade are free and do not change the run they are given', () => {
  const run = runWith(7)
  const added = addCard(run, makeCard('break', 'reward-r-0'))
  const upgraded = applyUpgrade(run, 'starter-6')
  expect(added.bounty).toBe(7)
  expect(added.deck).toHaveLength(11)
  expect(upgraded.deck.find((c) => c.uid === 'starter-6')).toMatchObject({ upgraded: true, repeat: 4 })
  expect(run.deck).toHaveLength(10)
  expect(run.deck.find((c) => c.uid === 'starter-6')?.upgraded).toBe(false)
})

/** The three cards only floor 2 offers. */
const FLOOR_2_IDS = ['forHits', 'defStrike', 'raiseInterrupt']

// Checks floor 1 offers are exactly what the pool gave before floor 2 existed, for the same rng, and never hold a floor 2 card.
test('floor1OffersHaveNoNewCards', () => {
  for (let n = 0; n < 60; n++) {
    const rng = () => createRng(`floor1-${n}`).fork('room:r2')
    const before = rng()
      .shuffle(CARD_POOL)
      .slice(0, 3)
      .map((e, i) => makeCard(e.id, `reward-r2-${i}`, e.condition ? { condition: e.condition } : {}))
    const offers = rewardOffers(rng(), 'r2', 1)
    expect(offers).toEqual(before)
    expect(rewardOffers(rng(), 'r2')).toEqual(before)
    expect(offers.some((c) => FLOOR_2_IDS.includes(c.id))).toBe(false)
  }
})

// Checks floor 2 offers can hold each of the three new cards, stay three different cards and replay the same for the same seed.
test('floor2OffersCanHaveThem', () => {
  const seen = new Set<string>()
  for (let n = 0; n < 60; n++) {
    const offers = rewardOffers(createRng(`floor2-${n}`).fork('room:f2-r1a'), 'f2-r1a', 2)
    expect(offers).toEqual(rewardOffers(createRng(`floor2-${n}`).fork('room:f2-r1a'), 'f2-r1a', 2))
    expect(new Set(offers.map((c) => `${c.id}:${JSON.stringify(c.condition ?? null)}`)).size).toBe(3)
    offers.forEach((c) => seen.add(c.id))
  }
  expect(FLOOR_2_IDS.every((id) => seen.has(id))).toBe(true)
})

// Checks the two floor 2 headers can be upgraded and raise cannot.
test('forHitsAndDefStrikeAreUpgradeable', () => {
  const deck = [makeCard('forHits', 'a'), makeCard('defStrike', 'b'), makeCard('raiseInterrupt', 'c')]
  expect(upgradeable(deck).map((c) => c.uid)).toEqual(['a', 'b'])
})

/** Offers recorded from rewardOffers at 0c9b1a8 for seeds golden-0 to golden-11, room r3a on floor 1 and f2-r3a on floor 2, written as id and any if condition. */
const RECORDED_OFFERS: Record<1 | 2, string[][]> = {
  1: [
    ['tryExcept', 'if x is not None', 'print'],
    ['for', 'assign', 'if x is not None'],
    ['for', 'break', 'assign'],
    ['assign', 'if bug.hp < 10', 'print'],
    ['if bug.hp < 10', 'break', 'for'],
    ['break', 'assign', 'squash'],
    ['print', 'tryExcept', 'if x is not None'],
    ['if bug.hp < 10', 'tryExcept', 'print'],
    ['if bug.hp < 10', 'assign', 'squash'],
    ['tryExcept', 'assign', 'if moth.laps > 2'],
    ['print', 'if bug.hp < 10', 'for'],
    ['break', 'if bug.hp < 10', 'print'],
  ],
  2: [
    ['assign', 'break', 'squash'],
    ['squash', 'tryExcept', 'print'],
    ['defStrike', 'tryExcept', 'print'],
    ['break', 'assign', 'tryExcept'],
    ['defStrike', 'tryExcept', 'raiseInterrupt'],
    ['if x is not None', 'if bug.hp < 10', 'raiseInterrupt'],
    ['raiseInterrupt', 'assign', 'print'],
    ['print', 'if x is not None', 'squash'],
    ['if moth.laps > 2', 'break', 'forHits'],
    ['forHits', 'raiseInterrupt', 'print'],
    ['if moth.laps > 2', 'forHits', 'tryExcept'],
    ['break', 'tryExcept', 'defStrike'],
  ],
}

// Writes an offered card as its id and, for an if, its condition, the way RECORDED_OFFERS lists them.
function offerName(card: { id: string; condition?: { subject: string; op: string; value?: number } }): string {
  const c = card.condition
  return c ? `${card.id} ${c.subject} ${c.op}${c.value !== undefined ? ` ${c.value}` : ''}` : card.id
}

// Checks floor 1 and floor 2 offers are byte for byte what the deployed stage 4 build gave for the same seeds, so floor 3's cards never move them.
test('floor1And2OffersUnchanged', () => {
  for (const floor of [1, 2] as const) {
    const room = floor === 1 ? 'r3a' : 'f2-r3a'
    RECORDED_OFFERS[floor].forEach((expected, n) => {
      const offers = rewardOffers(createRng(`golden-${n}`).fork(`room:${room}`), room, floor)
      expect(offers.map(offerName), `floor ${floor} golden-${n}`).toEqual(expected)
      expect(offers.map((c) => c.uid)).toEqual([0, 1, 2].map((i) => `reward-${room}-${i}`))
    })
  }
})

/** The three cards only floor 3 offers. */
const FLOOR_3_IDS = ['withOpen', 'fall', 'sumHand']

// Checks floor 3 offers can hold each of its three cards and the floor 2 cards, stay three different cards, replay the same for the same seed, and that floors 1 and 2 never offer a floor 3 card.
test('floor3OffersIncludeNewCards', () => {
  expect(FLOOR_3_CARDS.map((e) => e.id)).toEqual(FLOOR_3_IDS)
  const seen = new Set<string>()
  for (let n = 0; n < 80; n++) {
    const rng = () => createRng(`floor3-${n}`).fork('room:f3-r1a')
    const offers = rewardOffers(rng(), 'f3-r1a', 3)
    expect(offers).toEqual(rewardOffers(rng(), 'f3-r1a', 3))
    expect(new Set(offers.map(offerName)).size).toBe(3)
    offers.forEach((c) => seen.add(c.id))
    for (const floor of [1, 2] as const) expect(rewardOffers(rng(), 'f3-r1a', floor).some((c) => FLOOR_3_IDS.includes(c.id))).toBe(false)
  }
  expect([...FLOOR_3_IDS, 'forHits', 'defStrike', 'raiseInterrupt'].every((id) => seen.has(id))).toBe(true)
})

// Checks all three floor 3 cards can be upgraded, since each has an upgrade.
test('floor3CardsAreUpgradeable', () => {
  const deck = [makeCard('withOpen', 'a'), makeCard('fall', 'b'), makeCard('sumHand', 'c')]
  expect(upgradeable(deck).map((c) => c.uid)).toEqual(['a', 'b', 'c'])
})

// Checks a Rubber Duck costs 15 Bug Bounty and adds one to the run, and 14 is refused with not_enough_bounty, changing nothing.
test('buyDuckCosts15', () => {
  expect(DUCK_PRICE).toBe(15)
  const run = runWith(15)
  expect(run.ducks).toBe(0)
  const bought = buyDuck(run)
  expect(bought).toEqual({ ok: true, run: { ...run, bounty: 0, ducks: 1 } })
  expect(run).toMatchObject({ bounty: 15, ducks: 0 })
  expect(buyDuck(runWith(14))).toEqual({ ok: false, reason: 'not_enough_bounty' })
})

// Checks a run carrying three ducks is refused with desk_full, even with Bug Bounty to spare, and the duck count never passes three.
test('buyDuckRefusesDeskFullAtThree', () => {
  expect(MAX_DUCKS).toBe(3)
  let run = runWith(100)
  for (let i = 0; i < MAX_DUCKS; i++) {
    const result = buyDuck(run)
    if (!result.ok) throw new Error(result.reason)
    run = result.run
  }
  expect(run).toMatchObject({ ducks: 3, bounty: 55 })
  expect(buyDuck(run)).toEqual({ ok: false, reason: 'desk_full' })
  expect(buyDuck({ ...run, bounty: 0 })).toEqual({ ok: false, reason: 'desk_full' })
})
