/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the card rewards after a fight and everything the shop can do to a deck.
 * Decision: Every shop action returns a new run and a reason when it refuses, so the shop screen can show the reason in words and never has to guess.
 */
import { expect, test } from 'vitest'
import { makeCard } from '../../src/core/cards.ts'
import { createRng } from '../../src/core/rng.ts'
import { newRun } from '../../src/core/run.ts'
import type { RunState } from '../../src/core/run.ts'
import {
  SHOP_PRICES,
  addCard,
  applyUpgrade,
  buyCard,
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
