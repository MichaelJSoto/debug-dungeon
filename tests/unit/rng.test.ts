/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Unit tests for the seeded random number generator every game rule draws from.
 * Decision: Tests check behavior (repeatable streams, bounds, no mutation, fork independence), not exact numbers, so the algorithm can change without rewriting them.
 */
import { expect, test } from 'vitest'
import { createRng } from '../../src/core/rng.ts'

// Checks that two generators built from the same seed give the same numbers in the same order.
test('same seed gives the same sequence', () => {
  const a = createRng('run-42'), b = createRng('run-42')
  expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()])
})

// Checks that different seeds start on different numbers.
test('different seeds differ', () => {
  expect(createRng('a').next()).not.toEqual(createRng('b').next())
})

// Checks that int never leaves its inclusive range and reaches every value in it.
test('int stays inside inclusive bounds over 10k draws', () => {
  const r = createRng('bounds'); const seen = new Set<number>()
  for (let i = 0; i < 10_000; i++) { const n = r.int(1, 6); expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(6); seen.add(n) }
  expect(seen.size).toBe(6)
})

// Checks that shuffle returns every original item and leaves the source array untouched.
test('shuffle keeps every item and does not mutate', () => {
  const src = [1, 2, 3, 4, 5]; const out = createRng('s').shuffle(src)
  expect([...out].sort()).toEqual(src); expect(src).toEqual([1, 2, 3, 4, 5])
})

// Checks that a fork depends only on the parent seed and label, not on draws already made from the parent.
test('fork streams are independent of draw order on the parent', () => {
  const a = createRng('p'); a.next(); const fa = a.fork('floor')
  const b = createRng('p'); const fb = b.fork('floor')
  expect(fa.next()).toEqual(fb.next())
})
