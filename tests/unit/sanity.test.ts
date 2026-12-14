/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Sanity check that the Vitest setup runs.
 * Decision: One trivial assertion, so a failure here means the test tooling is broken, not the game.
 */
import { expect, test } from 'vitest'

// Checks that Vitest runs and basic arithmetic holds.
test('1 + 1 equals 2', () => {
  expect(1 + 1).toBe(2)
})
