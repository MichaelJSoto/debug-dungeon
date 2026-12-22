/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.4
 * Intent: Unit tests for run state: the starter run, fight rewards, rest and between floors healing, Bug Bounty banking (Warm cache's starting Bug Bounty left out) and proving tiers.
 * Decision: Tests use the exact numbers from the plan, so a balance change shows up as a failing test before it reaches a player. Version 1.3 (stage 5, Task 8): a run can stand on floor 3, and a run that clears all three floors banks its base plus 30%. Version 1.4 (stage 6, Task 1): a run fixes the full hint's price when it starts: 0 on Beginner under rules 2 or later, 10 on Student and on any run started with no rules marker.
 */
import { expect, test } from 'vitest'
import { BETWEEN_FLOORS_HEAL_PERCENT, bankOnEnd, fightReward, healBetweenFloors, newRun, proveTiers, rest } from '../../src/core/run.ts'
import { FULL_HINT_COST, fullHintCost } from '../../src/core/typedFight.ts'

const NO_BONUS = { noHints: false, firstTry: false, fast: false }
const ALL_BONUS = { noHints: true, firstTry: true, fast: true }

// Checks the starting HP, Bug Bounty and the ten starter cards with deterministic uids.
test('new run starts at 40 HP with 10 cards', () => {
  const run = newRun('seed-1', 'student')
  expect(run.hp).toBe(40)
  expect(run.maxHp).toBe(40)
  expect(run.bounty).toBe(0)
  expect(run.floorsCleared).toBe(0)
  expect(run.floor).toBe(1)
  expect(run.provedTiers).toEqual([])
  expect(run.deck).toHaveLength(10)
  expect(run.deck.map((c) => c.id)).toEqual([
    'print', 'print', 'print', 'assign', 'assign', 'if', 'for', 'tryExcept', 'squash', 'break',
  ])
  expect(run.deck.map((c) => c.uid)).toEqual(Array.from({ length: 10 }, (_, i) => `starter-${i}`))
  expect(run.deck.find((c) => c.id === 'if')?.condition).toEqual({ subject: 'bug.hp', op: '<', value: 10 })
  expect(newRun('seed-1', 'student')).toEqual(run)
})

// Checks the base pay for each fight kind with no bonuses.
test('normal fight pays 10, elite 20, boss 30', () => {
  expect(fightReward('normal', NO_BONUS)).toBe(10)
  expect(fightReward('elite', NO_BONUS)).toBe(20)
  expect(fightReward('boss', NO_BONUS)).toBe(30)
})

// Checks that each true bonus adds 5 on a boss fight.
test('boss with all three bonuses pays 45', () => {
  expect(fightReward('boss', ALL_BONUS)).toBe(45)
})

// Checks that a normal fight ignores clean-code bonuses.
test('normal fight with all three bonuses still pays 10', () => {
  expect(fightReward('normal', ALL_BONUS)).toBe(10)
})

// Checks that rest heals 30% of max (12) and leaves the input run unchanged.
test('rest at 20/40 heals to 32', () => {
  const run = { ...newRun('s', 'student'), hp: 20 }
  expect(rest(run).hp).toBe(32)
  expect(run.hp).toBe(20)
})

// Checks that rest never heals past max HP.
test('rest at 35/40 caps at 40', () => {
  expect(rest({ ...newRun('s', 'student'), hp: 35 }).hp).toBe(40)
})

// Checks the student bank rate: 25% plus 10% for one floor cleared.
test('student bank with 100 held and 1 floor cleared is 35', () => {
  expect(bankOnEnd({ ...newRun('s', 'student'), bounty: 100, floorsCleared: 1 })).toBe(35)
})

// Checks the beginner bank rate starts at 50%.
test('beginner bank with 100 held and 0 floors is 50', () => {
  expect(bankOnEnd({ ...newRun('s', 'beginner'), bounty: 100 })).toBe(50)
})

// Checks that banking rounds down (25% of 33 is 8.25).
test('bank rounds down: student, 33 held, 0 floors is 8', () => {
  expect(bankOnEnd({ ...newRun('s', 'student'), bounty: 33 })).toBe(8)
})

// Checks that proving tiers merges, drops duplicates, sorts, and leaves the input run unchanged.
test('proveTiers merges without duplicates', () => {
  const run = { ...newRun('s', 'student'), provedTiers: [3, 1] }
  expect(proveTiers(run, [2, 3, 2]).provedTiers).toEqual([1, 2, 3])
  expect(run.provedTiers).toEqual([3, 1])
})

// Checks the walk down heals 30% of max HP, rounded down, never past max, and leaves the input run unchanged.
test('between floors heals 30% of max HP', () => {
  expect(BETWEEN_FLOORS_HEAL_PERCENT).toBe(30)
  const run = { ...newRun('s', 'student'), hp: 10 }
  expect(healBetweenFloors(run).hp).toBe(22)
  expect(run.hp).toBe(10)
  expect(healBetweenFloors({ ...run, hp: 39 }).hp).toBe(40)
  expect(healBetweenFloors({ ...run, maxHp: 45, hp: 10 }).hp).toBe(23)
})

// Checks a run on two floors banks the difficulty base plus 20%.
test('beginner bank with 100 held and 2 floors cleared is 70', () => {
  expect(bankOnEnd({ ...newRun('s', 'beginner'), bounty: 100, floorsCleared: 2 })).toBe(70)
})

// Checks Warm cache's 15 starting Bug Bounty is left out of the bank: only what the run earned on top of it is banked, and a run that spent into it banks nothing.
test('warmCacheIsNotBanked', () => {
  const warm = newRun('s', 'beginner', ['warmCache'])
  expect(bankOnEnd(warm)).toBe(0)
  expect(bankOnEnd({ ...warm, bounty: 115 })).toBe(50)
  expect(bankOnEnd({ ...warm, bounty: 115, floorsCleared: 2 })).toBe(70)
  expect(bankOnEnd({ ...warm, bounty: 5 })).toBe(0)
  expect(bankOnEnd({ ...newRun('s', 'beginner'), bounty: 115 })).toBe(57)
})

// Checks a run that clears all three floors banks the base plus 30%: 80 of 100 on Beginner, 55 on Student.
test('a three-floor run banks the base plus 30%', () => {
  const run = { ...newRun('bank-3', 'beginner'), floor: 3 as const, bounty: 100, floorsCleared: 3 }
  expect(bankOnEnd(run)).toBe(80)
  expect(bankOnEnd({ ...run, difficulty: 'student' })).toBe(55)
})

// Checks the full hint's price is fixed on the run when it starts: free on Beginner under rules 2 or later, the old 10 on Student and on any run started with no rules marker.
test('a run keeps the full hint price it started with', () => {
  expect(fullHintCost('beginner', 2)).toBe(0)
  expect(fullHintCost('beginner', 3)).toBe(0)
  expect(fullHintCost('beginner', 1)).toBe(FULL_HINT_COST)
  expect(fullHintCost('beginner', undefined)).toBe(FULL_HINT_COST)
  expect(fullHintCost('student', 2)).toBe(FULL_HINT_COST)
  expect(fullHintCost('student', undefined)).toBe(FULL_HINT_COST)
  expect(newRun('s', 'beginner').fullHintCost).toBe(10)
  expect(newRun('s', 'beginner', [], 2).fullHintCost).toBe(0)
  expect(newRun('s', 'student', ['extraRam'], 2).fullHintCost).toBe(10)
})
