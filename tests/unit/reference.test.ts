/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.2
 * Intent: Checks The Repo's reference cards: one per concept tier, named as the rest of the game names the tier, short enough to read on a phone, and for each tier every bug that proves it.
 * Decision: The bug a card points to is checked against the challenge data, so a card can never send a player to a bug that doesn't prove its tier, and names every bug that does, since an elite is one of three picked by seed and a player may never meet it; tier 1 is proved only by finishing the first day, so its card names the first day's Logic Bomb. That every example is real Python is checked in Pyodide in tests/python/program-compiles.test.ts. Version 1.2 (stage 5, Task 7): tier 7 joins the cards: its example holds three short examples split by blank lines, one for each idea it teaches, so it may run to 16 lines where the others keep to 8, and its dashed card names the Recursion Wraith and the Memory Leak. Every tier 7 challenge is posed by a floor 3 typed bug, so the prover check covers it from the challenge data.
 */
import { expect, test } from 'vitest'
import { REFERENCE_CARDS, TIERS as REFERENCE_TIERS, TIER_PROVER } from '../../src/content/reference.ts'
import { TIER_NAMES, bugName } from '../../src/screens/between/words.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import type { AnyBugId } from '../../src/core/bugs.ts'

/** The seven concept tiers, in order. */
const TIERS = [1, 2, 3, 4, 5, 6, 7] as const

/** The most lines an example may have: eight for a tier with one idea, and room for three short examples, each under a comment that names it and split by blank lines, on tier 7, which teaches three. */
const MAX_LINES: Record<number, number> = { 7: 16 }

/** The widest example line, in characters, that still fits a 360 pixel phone at the base text size. */
const PHONE_LINE = 24

// Checks there is one card per tier, in order, each with the tier's game name.
test('one reference card per tier, named as the game names the tier', () => {
  expect(Object.keys(REFERENCE_CARDS)).toEqual(['1', '2', '3', '4', '5', '6', '7'])
  expect(Object.keys(TIER_PROVER)).toEqual(['1', '2', '3', '4', '5', '6', '7'])
  expect(REFERENCE_TIERS).toEqual(TIERS)
  for (const tier of TIERS) expect(REFERENCE_CARDS[tier].name).toBe(TIER_NAMES[tier])
})

// Checks each card's words are one plain sentence and its example is a few short lines with no tabs or dashes.
test('every reference card reads on a phone', () => {
  for (const tier of TIERS) {
    const card = REFERENCE_CARDS[tier]
    expect(card.concepts).toMatch(/^[A-Z].*\.$/)
    const lines = card.example.split('\n')
    expect(lines.length).toBeGreaterThanOrEqual(3)
    expect(lines.length, `tier ${tier}`).toBeLessThanOrEqual(MAX_LINES[tier] ?? 8)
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

// Checks the tier 7 card teaches its three ideas with one short example each, in the order its sentence names them: a function that calls itself with a base case, a comprehension, and a with block, and that its dashed card names the Recursion Wraith and the Memory Leak.
test('the tier 7 card has one short example for each of its three ideas', () => {
  const card = REFERENCE_CARDS[7]
  expect(card.name).toBe('Deeper')
  expect(card.concepts).toMatch(/base case.*comprehension.*with/)
  const parts = card.example.split('\n\n')
  expect(parts).toHaveLength(3)
  expect(parts[0]).toMatch(/^# .+\ndef (\w+)\(n\):\n[\s\S]*\bif n == 0\b[\s\S]*\b\1\(n - 1\)/)
  expect(parts[1]).toMatch(/\[[^\]]* for \w+ in \w+\]/)
  expect(parts[2]).toMatch(/with open\(/)
  for (const part of parts) expect(part).toMatch(/^# \S/)
  for (const part of parts) expect(part.split('\n').length, part).toBeLessThanOrEqual(5)
  expect(TIER_PROVER[7]).toContain('the Recursion Wraith')
  expect(TIER_PROVER[7]).toContain('the Memory Leak')
})
