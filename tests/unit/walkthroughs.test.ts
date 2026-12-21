/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.0
 * Intent: Checks the senior dev's seven walkthroughs: one per concept tier, each a few short steps that build one small program, readable on a phone and written in the senior dev's patient voice.
 * Decision: The rules are the ones the stage 6 design sets, checked on the data so a later edit can't break a panel that only reads it. A step's code is the whole example so far, so each step must keep the last step's lines in order, adding lines or editing one in place but never moving or dropping one, and its new lines are the ones the panel marks. A step adds one or two lines of work, plus any header line that only opens a block (def, if, for, try and the like), since a block can't run without its first line inside it and a try can't run without its except. That every step really runs, and prints what its comments say, is checked in Pyodide in tests/python/walkthroughs.test.ts.
 */
import { expect, test } from 'vitest'
import { TIER_7_PARTS, WALKTHROUGHS } from '../../src/content/walkthroughs.ts'
import type { WalkthroughPart } from '../../src/content/walkthroughs.ts'

/** The seven concept tiers, in order. */
const TIERS = [1, 2, 3, 4, 5, 6, 7] as const

/** The widest code line, in characters, that still fits a 360 pixel phone at the base text size, as on The Repo's reference cards. */
const PHONE_LINE = 24

/** The longest a step's words may be, so a step reads at a glance. */
const LONGEST_SAY = 220

// Lists every part of every walkthrough with a name for failure messages.
function everyPart(): { name: string; part: WalkthroughPart }[] {
  return TIERS.flatMap((tier) => WALKTHROUGHS[tier].parts.map((part, i) => ({ name: `tier ${tier} part ${i}`, part })))
}

// Returns whether a line only opens a block: it ends in a colon, like def, if, for, while, try, except, else and with.
function opensBlock(line: string): boolean {
  return /:\s*(#.*)?$/.test(line)
}

// Returns whether the kept lines appear in the earlier list in the same order, each used once.
function inOrder(kept: readonly string[], earlier: readonly string[]): boolean {
  let at = 0
  for (const line of kept) {
    while (at < earlier.length && earlier[at] !== line) at++
    if (at === earlier.length) return false
    at++
  }
  return true
}

// Counts the sentences in a step's words: each ends in a full stop, a question mark or an exclamation mark before a space or the end.
function sentences(say: string): number {
  return say.match(/[.!?](?=\s|$)/g)?.length ?? 0
}

// Checks there is one walkthrough per tier, in order, each naming its own tier.
test('one walkthrough per concept tier', () => {
  expect(Object.keys(WALKTHROUGHS)).toEqual(['1', '2', '3', '4', '5', '6', '7'])
  for (const tier of TIERS) expect(WALKTHROUGHS[tier].tier).toBe(tier)
})

// Checks tiers 1 to 6 have one part of three to five steps, and tier 7 has three parts of three or four steps each.
test('tiers 1 to 6 have one part, tier 7 has three', () => {
  for (const tier of TIERS.slice(0, 6)) {
    const parts = WALKTHROUGHS[tier].parts
    expect(parts, `tier ${tier}`).toHaveLength(1)
    expect(parts[0].steps.length, `tier ${tier}`).toBeGreaterThanOrEqual(3)
    expect(parts[0].steps.length, `tier ${tier}`).toBeLessThanOrEqual(5)
  }
  const deeper = WALKTHROUGHS[7].parts
  expect(deeper).toHaveLength(3)
  for (const part of deeper) {
    expect(part.steps.length, part.idea).toBeGreaterThanOrEqual(3)
    expect(part.steps.length, part.idea).toBeLessThanOrEqual(4)
  }
})

// Checks tier 7's parts come in the order recursion, comprehensions, with blocks, named for its tabs, and that TIER_7_PARTS points each rule at its part.
test("tier 7's parts are recursion, comprehensions and with blocks, in that order", () => {
  expect(WALKTHROUGHS[7].parts.map((part) => part.idea)).toEqual(['Recursion', 'Comprehensions', 'with blocks'])
  expect(TIER_7_PARTS).toEqual({ usesRecursion: 0, usesComprehension: 1, usesWith: 2 })
  const [recursion, comprehension, withBlock] = WALKTHROUGHS[7].parts.map((part) => part.steps[part.steps.length - 1].code)
  expect(recursion).toMatch(/def (\w+)\([^)]*\):[\s\S]*\n\s+\1\(/)
  expect(comprehension).toMatch(/\[\w+ for \w+ in \w+/)
  expect(withBlock).toMatch(/\nwith open\(/)
})

// Checks every part has a short idea name and an output, and that its last step's words point at what it prints.
test('every part has a short idea name and an output', () => {
  for (const { name, part } of everyPart()) {
    expect(part.idea.length, name).toBeGreaterThan(0)
    expect(part.idea.length, name).toBeLessThanOrEqual(16)
    expect(part.output.length, name).toBeGreaterThan(0)
    expect(part.steps[part.steps.length - 1].say, name).toMatch(/output/i)
  }
})

// Checks each step keeps the last step's lines in order and marks exactly the lines it added or edited, one or two lines of work at a time.
test('each step builds on the last, never moving or dropping a line', () => {
  for (const { name, part } of everyPart()) {
    let earlier: string[] = []
    part.steps.forEach((step, s) => {
      const where = `${name} step ${s + 1}`
      const lines = step.code.split('\n')
      expect(step.newLines.length, where).toBeGreaterThan(0)
      expect([...step.newLines].sort((a, b) => a - b), where).toEqual(step.newLines)
      expect(new Set(step.newLines).size, where).toBe(step.newLines.length)
      for (const n of step.newLines) {
        expect(Number.isInteger(n), where).toBe(true)
        expect(n, where).toBeGreaterThanOrEqual(1)
        expect(n, where).toBeLessThanOrEqual(lines.length)
      }
      const kept = lines.filter((_, i) => !step.newLines.includes(i + 1))
      expect(inOrder(kept, earlier), `${where} reorders or drops a line`).toBe(true)
      expect(earlier.length - kept.length, `${where} drops a line instead of editing it`).toBeLessThanOrEqual(step.newLines.length)
      const work = step.newLines.map((n) => lines[n - 1]).filter((line) => line.trim() !== '' && !opensBlock(line))
      expect(work.length, `${where} adds too much at once`).toBeLessThanOrEqual(2)
      earlier = lines
    })
  }
})

// Checks every code line fits a phone and every print says in a comment what it prints, as the reference cards do.
test('every code line fits a phone and every print has a comment', () => {
  for (const { name, part } of everyPart()) {
    for (const step of part.steps) {
      for (const line of step.code.split('\n')) {
        expect(line.length, `${name}: ${line}`).toBeLessThanOrEqual(PHONE_LINE)
        expect(line, name).not.toMatch(/\t|\s$/)
        if (line.includes('print(')) expect(line, name).toMatch(/\)  # \S/)
      }
    }
  }
})

// Checks every step's words are one or two short sentences in a patient voice, with no dashes, no "simply" or "just" and nothing that blames the player.
test("every step's words are one or two short, kind sentences", () => {
  for (const { name, part } of everyPart()) {
    part.steps.forEach((step, s) => {
      const where = `${name} step ${s + 1}: ${step.say}`
      expect(step.say, where).toMatch(/^\S.*[.!?]$/)
      expect(sentences(step.say), where).toBeGreaterThanOrEqual(1)
      expect(sentences(step.say), where).toBeLessThanOrEqual(2)
      expect(step.say.length, where).toBeLessThan(LONGEST_SAY)
      expect(step.say, where).not.toMatch(/[\u2013\u2014]/)
      expect(step.say, where).not.toMatch(/\b(simply|just|obviously|easy|wrong|invalid)\b/i)
    })
    expect(part.idea, name).not.toMatch(/[\u2013\u2014]/)
  }
})
