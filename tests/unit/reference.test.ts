/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.1
 * Intent: Checks The Repo's reference cards: one per concept tier, named as the rest of the game names the tier, short enough to read on a phone, and for each tier every bug that proves it.
 * Decision: The bug a card points to is checked against the challenge data, so a card can never send a player to a bug that doesn't prove its tier, and names every bug that does, since an elite is one of three picked by seed and a player may never meet it; tier 1 is proved only by finishing the first day, so its card names the first day's Logic Bomb. That every example is real Python is checked in Pyodide in tests/python/program-compiles.test.ts.
 */
import { expect, test } from 'vitest'
import { REFERENCE_CARDS, TIER_PROVER } from '../../src/content/reference.ts'
import { TIER_NAMES, bugName } from '../../src/screens/between/words.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import type { AnyBugId } from '../../src/core/bugs.ts'

/** The six concept tiers, in order. */
const TIERS = [1, 2, 3, 4, 5, 6] as const

/** The widest example line, in characters, that still fits a 360 pixel phone at the base text size. */
const PHONE_LINE = 24

// Checks there is one card per tier, in order, each with the tier's game name.
test('one reference card per tier, named as the game names the tier', () => {
  expect(Object.keys(REFERENCE_CARDS)).toEqual(['1', '2', '3', '4', '5', '6'])
  expect(Object.keys(TIER_PROVER)).toEqual(['1', '2', '3', '4', '5', '6'])
  for (const tier of TIERS) expect(REFERENCE_CARDS[tier].name).toBe(TIER_NAMES[tier])
})

// Checks each card's words are one plain sentence and its example is a few short lines with no tabs or dashes.
test('every reference card reads on a phone', () => {
  for (const tier of TIERS) {
    const card = REFERENCE_CARDS[tier]
    expect(card.concepts).toMatch(/^[A-Z].*\.$/)
    const lines = card.example.split('\n')
    expect(lines.length).toBeGreaterThanOrEqual(3)
    expect(lines.length).toBeLessThanOrEqual(8)
    for (const line of lines) {
      expect(line.length, `tier ${tier}: ${line}`).toBeLessThanOrEqual(PHONE_LINE)
      expect(line).not.toMatch(/\t|\s$/)
    }
    for (const words of [card.name, card.concepts, card.example, TIER_PROVER[tier]]) expect(words).not.toMatch(/\u2014|\u2013/)
  }
})

// Checks each tier's words name every bug whose typed round really proves that tier, and tier 1 points to the first day.
test('TIER_PROVER names every bug that proves each tier', () => {
  expect(TIER_PROVER[1]).toBe('the Logic Bomb on your first day')
  for (const tier of TIERS.slice(1)) {
    const provers = Object.values(PYTHON_CHALLENGES)
      .filter((c) => c.tier === tier && c.bug !== 'seniorDev')
      .map((c) => bugName(c.bug as AnyBugId))
    expect(provers.length).toBeGreaterThan(0)
    for (const name of provers) expect(TIER_PROVER[tier], `tier ${tier}: ${name}`).toContain(name)
  }
})
