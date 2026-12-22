/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.2
 * Intent: Checks the senior dev's seven walkthroughs: one per concept tier, each a few short steps that build one small program, readable on a phone and written in the senior dev's patient voice.
 * Decision: The rules are the ones the stage 6 design sets, checked on the data so a later edit can't break a panel that only reads it. A step's code is the whole example so far, so each step must keep the last step's lines in order, adding lines or editing one in place but never moving or dropping one, and its new lines are the ones the panel marks. A step adds one or two lines of work, plus any header line that only opens a block (def, if, for, try and the like), since a block can't run without its first line inside it and a try can't run without its except. That every step really runs, and prints what its comments say, is checked in Pyodide in tests/python/walkthroughs.test.ts. Version 1.1 (stage 6, Task 3 fix round 1): A walkthrough teaches a tier without handing over a round, so no line of any step may match a line of any typed round's reference answer once both are written the same way: every name becomes _, keywords and literals stay, comments and indents go. A line of four pieces or fewer (else:, break, return x, total = 0, x + y) and a block's opening line with no literal in it (for x in xs:, with open(p) as f:) are the language's small change that any two programs share, so they are left out; anything longer, or any opening line that carries a number or a text, like for i in range(1, 6):, counts. Two more checks hold the walkthroughs to what the rounds need: tier 3 loops straight over a list and leaves it with break, as the Logic Bomb's rounds do, and tier 7's recursion hands back a value built from its own call's answer, as every tier 7 recursion round does. Version 1.2 (stage 7): every step's words must mark their code, and their length is counted without the marks.
 */
import { expect, test } from 'vitest'
import { TIER_7_PARTS, WALKTHROUGHS } from '../../src/content/walkthroughs.ts'
import type { WalkthroughPart } from '../../src/content/walkthroughs.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'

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

/** Python's keywords, which stay as they are when a line is written the same way; every other name becomes _. */
const KEYWORDS = new Set(
  'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '),
)

/** The fewest pieces a line needs before sharing it with a round's answer could hand anything over. */
const SHARED_PIECES = 5

// Splits a code line into its pieces (texts, numbers, names, operators), dropping the comment, the indent and the spaces.
function pieces(line: string): string[] {
  const found: string[] = []
  for (const [piece] of line.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\d+(?:\.\d+)?|[A-Za-z_]\w*|\/\/|\*\*|[=!<>+\-*/%]=|\S/g)) {
    if (piece === '#') break
    found.push(piece)
  }
  return found
}

// Writes a code line the same way whatever its names are: every name becomes _, keywords and literals stay; returns null for a line too small to give anything away (four pieces or fewer, or a block's opening line with no number or text in it).
function sameWay(line: string): string | null {
  const found = pieces(line)
  const literal = found.some((piece) => /^["'\d]/.test(piece))
  if (found.length < SHARED_PIECES) return null
  if (found[found.length - 1] === ':' && !literal) return null
  return found.map((piece) => (/^[A-Za-z_]/.test(piece) && !KEYWORDS.has(piece) ? '_' : piece)).join(' ')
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
  expect(recursion).toMatch(/def (\w+)\([^)]*\):[\s\S]*\n\s+.*\b\1\(/)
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

// Checks the code in every step's words sits between backticks, so the panel sets it as code: the marks come in pairs, and nothing outside them has brackets, an equals sign, quotes, a dotted name or a name that is never English.
test("every step's words mark their code", () => {
  for (const { name, part } of everyPart()) {
    part.steps.forEach((step, s) => {
      const where = `${name} step ${s + 1}: ${step.say}`
      const split = step.say.split('`')
      expect(split.length % 2, where).toBe(1)
      const words = split.filter((_, i) => i % 2 === 0).join(' ')
      expect(words, where).not.toMatch(/[()[\]{}=_"]|\w\.\w|\b(append|def|elif|int|len|mins|print|range|secs|str|tix)\b/)
    })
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
      expect(step.say.replaceAll('`', '').length, where).toBeLessThan(LONGEST_SAY)
      expect(step.say, where).not.toMatch(/[\u2013\u2014]/)
      expect(step.say, where).not.toMatch(/\b(simply|just|obviously|easy|wrong|invalid)\b/i)
    })
    expect(part.idea, name).not.toMatch(/[\u2013\u2014]/)
  }
})

// Checks no line of any step, written the same way, is a line of any typed round's reference answer, so a walkthrough never hands over a round.
test("no walkthrough line is a line of a round's answer", () => {
  const answers = new Map<string, string>()
  for (const challenge of Object.values(PYTHON_CHALLENGES)) {
    for (const line of challenge.reference.split('\n')) {
      const same = sameWay(line)
      if (same !== null) answers.set(same, `${challenge.id}: ${line.trim()}`)
    }
  }
  const shared: string[] = []
  for (const { name, part } of everyPart()) {
    for (const step of part.steps) {
      for (const line of step.code.split('\n')) {
        const same = sameWay(line)
        if (same !== null && answers.has(same)) shared.push(`${name}: ${line.trim()} is ${answers.get(same)}`)
      }
    }
  }
  expect([...new Set(shared)]).toEqual([])
})

// Checks the guard itself: it catches a round's line with new names, and lets the language's small change through.
test('the answer guard writes lines the same way whatever their names', () => {
  expect(sameWay('for n in range(1, 6):  # 1 to 5')).toBe(sameWay('    for i in range(1, 6):'))
  expect(sameWay('    return 1 + copies(size // 2)')).toBe('return 1 + _ ( _ // 2 )')
  for (const small of ['else:', 'break', '    return kept', 'total = 0', 'for wire in wires:', 'with open(p) as f:', 'def bite(power):']) {
    expect(sameWay(small), small).toBeNull()
  }
})

// Checks tier 3 loops straight over a list it made and leaves the loop with break, as the Logic Bomb's tier 3 rounds need.
test('tier 3 loops over a list and leaves with break', () => {
  const steps = WALKTHROUGHS[3].parts[0].steps
  const final = steps[steps.length - 1].code
  const list = final.match(/^(\w+) = \[/m)?.[1]
  expect(list, 'tier 3 makes a list').toBeDefined()
  expect(final).toMatch(new RegExp(`^for \\w+ in ${list}:$`, 'm'))
  expect(final).toMatch(/^\s+break$/m)
})

// Checks tier 7's recursion hands back a value built from its own call's answer, never a call whose answer is thrown away.
test("tier 7's recursion builds its answer from its own call", () => {
  const steps = WALKTHROUGHS[7].parts[TIER_7_PARTS.usesRecursion].steps
  const lines = steps[steps.length - 1].code.split('\n')
  const name = lines[0].match(/^def (\w+)\(/)?.[1] ?? ''
  const call = lines.slice(1).find((line) => line.includes(`${name}(`) && /^\s/.test(line)) ?? ''
  expect(call, 'the function calls itself').not.toBe('')
  const kept = call.match(/^\s+(\w+) = /)?.[1]
  const handedBack = kept === undefined ? /^\s+return .*\S/.test(call) : lines.some((line) => new RegExp(`^\\s+return .*\\b${kept}\\b`).test(line) && line.trim() !== `return ${kept}`)
  expect(handedBack, call).toBe(true)
})
