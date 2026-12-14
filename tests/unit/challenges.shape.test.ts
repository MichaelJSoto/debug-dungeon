/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Shape tests for the typed challenges: every first-playable challenge exists and carries the fields, values and wording rules the game relies on.
 * Decision: This file checks shape and data only; whether references pass and wrong answers fail is proved in real Python by the runner tests, so this suite stays fast and needs no Pyodide.
 */
import { expect, test } from 'vitest'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import type { BehaviorCheck, Challenge } from '../../src/challenges/types.ts'
import { createRng } from '../../src/core/rng.ts'
import { generateFloor, tutorialFloor } from '../../src/core/floor.ts'

/** What the brief fixes for each challenge id. */
interface Expected {
  tier: number
  bug: string
  entry: 'function' | 'stdout'
  damageOnFail: number
  behaviorChecks: BehaviorCheck[]
}

const EXPECTED: Record<string, Expected> = {
  'tutorial-t1': { tier: 1, bug: 'seniorDev', entry: 'function', damageOnFail: 3, behaviorChecks: [] },
  'tutorial-t2': { tier: 2, bug: 'seniorDev', entry: 'function', damageOnFail: 3, behaviorChecks: [{ kind: 'usesIf' }] },
  'tutorial-t3': { tier: 3, bug: 'seniorDev', entry: 'stdout', damageOnFail: 3, behaviorChecks: [{ kind: 'usesLoop' }] },
  'spider-range': { tier: 3, bug: 'offByOneSpider', entry: 'stdout', damageOnFail: 5, behaviorChecks: [{ kind: 'usesLoop' }] },
  'bomb-1': { tier: 2, bug: 'logicBomb', entry: 'function', damageOnFail: 6, behaviorChecks: [{ kind: 'usesIf' }] },
  'bomb-2': {
    tier: 3,
    bug: 'logicBomb',
    entry: 'function',
    damageOnFail: 6,
    behaviorChecks: [{ kind: 'usesLoop' }, { kind: 'noLibraryCall', name: 'sum' }],
  },
  'bomb-3': { tier: 3, bug: 'logicBomb', entry: 'function', damageOnFail: 6, behaviorChecks: [{ kind: 'usesLoop' }] },
}

const ALL = Object.entries(PYTHON_CHALLENGES)
const DASHES = /[\u2013\u2014]/

// Lists every string in a challenge that the player reads.
function playerStrings(challenge: Challenge): string[] {
  return [challenge.prompt, challenge.hints.syntax, challenge.hints.full, ...challenge.wrongAnswers.map((wrong) => wrong.why)]
}

// Checks that the seven first-playable challenges are present and nothing else.
test('PYTHON_CHALLENGES holds exactly the seven first-playable ids', () => {
  expect(Object.keys(PYTHON_CHALLENGES).sort()).toEqual(Object.keys(EXPECTED).sort())
})

// Checks that every challenge id named by a floor room resolves to a challenge.
test('every challengeId on the tutorial and generated floors has a challenge', () => {
  const rooms = [...tutorialFloor().rooms, ...generateFloor(createRng('challenges'), { rooms: 8 }).rooms]
  const ids = rooms.flatMap((room) => room.challengeIds ?? [])
  expect(ids.length).toBeGreaterThan(0)
  for (const id of ids) expect(PYTHON_CHALLENGES[id], id).toBeDefined()
})

// Checks that each challenge is filed under its own id.
test.each(ALL)('%s has an id equal to its key', (key, challenge) => {
  expect(challenge.id).toBe(key)
})

// Checks tier, bug, entry kind, damage and behavior checks against the brief.
test.each(ALL)('%s matches the brief for tier, bug, entry, damage and behavior checks', (key, challenge) => {
  const expected = EXPECTED[key]
  expect(challenge.tier).toBe(expected.tier)
  expect(challenge.bug).toBe(expected.bug)
  expect(challenge.entry.kind).toBe(expected.entry)
  expect(challenge.damageOnFail).toBe(expected.damageOnFail)
  expect(challenge.behaviorChecks).toEqual(expected.behaviorChecks)
})

// Checks value tests: function entries get at least 3 args tests, stdout entries exactly 1 stdout test.
test.each(ALL)('%s has the right value tests for its entry kind', (_key, challenge) => {
  if (challenge.entry.kind === 'function') {
    expect(challenge.valueTests.length).toBeGreaterThanOrEqual(3)
    for (const valueTest of challenge.valueTests) {
      expect(valueTest).toHaveProperty('args')
      expect(valueTest).toHaveProperty('expected')
      if ('args' in valueTest) expect(Array.isArray(valueTest.args)).toBe(true)
    }
  } else {
    expect(challenge.valueTests).toHaveLength(1)
    const [only] = challenge.valueTests
    expect(only).toHaveProperty('stdout')
    if ('stdout' in only) {
      expect(only.stdout.length).toBeGreaterThan(0)
      expect(only.stdout).toBe(only.stdout.trim())
    }
  }
})

// Checks a function that takes a number has a zero test and one that takes a list has an empty-list test.
test.each(ALL)('%s tests zero or an empty list where its input allows it', (_key, challenge) => {
  const firstArgs = challenge.valueTests.flatMap((valueTest) => ('args' in valueTest ? [valueTest.args[0]] : []))
  if (firstArgs.some((arg) => typeof arg === 'number')) expect(firstArgs).toContain(0)
  if (firstArgs.some((arg) => Array.isArray(arg))) expect(firstArgs).toContainEqual([])
})

// Checks the reference and wrong answers are complete programs, and function ones define the entry function.
test.each(ALL)('%s has a runnable-shaped reference and at least one wrong answer', (_key, challenge) => {
  const programs = [challenge.reference, ...challenge.wrongAnswers.map((wrong) => wrong.code)]
  expect(challenge.wrongAnswers.length).toBeGreaterThanOrEqual(1)
  for (const code of programs) expect(code.trim().length).toBeGreaterThan(0)
  if (challenge.entry.kind === 'function') {
    const def = `def ${challenge.entry.name}(`
    for (const code of programs) expect(code.startsWith(def), code).toBe(true)
  }
  for (const wrong of challenge.wrongAnswers) {
    expect(wrong.code).not.toBe(challenge.reference)
    expect(wrong.why.trim().length).toBeGreaterThan(0)
  }
})

// Checks both hints are present and short enough to read at a glance.
test.each(ALL)('%s has a syntax hint and a full hint, each under 160 characters', (_key, challenge) => {
  for (const hint of [challenge.hints.syntax, challenge.hints.full]) {
    expect(hint.trim().length).toBeGreaterThan(0)
    expect(hint.length, hint).toBeLessThanOrEqual(160)
  }
})

// Checks no player-facing string carries an em dash or an en dash.
test.each(ALL)('%s has no em dash or en dash in any player-facing string', (_key, challenge) => {
  for (const text of playerStrings(challenge)) expect(text, text).not.toMatch(DASHES)
})
