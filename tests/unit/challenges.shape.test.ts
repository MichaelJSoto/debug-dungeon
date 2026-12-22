/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.7
 * Intent: Shape tests for the typed challenges: every challenge (the first playable's seven and floor 2's six) exists and carries the fields, values and wording rules the game relies on.
 * Decision: This file checks shape and data only; whether references pass and wrong answers fail is proved in real Python by the runner tests, so this suite stays fast and needs no Pyodide. A function answer may define helpers before its entry (the Hydra's bite before bites), so programs need to define the entry, not start with it. Version 1.3 (stage 5): the rules table the reducer reads (tier, speaker, damage and check counts, with no words) is written by hand beside the full challenges, so a test holds the two to the same ids and numbers. Version 1.4 (stage 5 fix round 1): a printed-output challenge writes every test's files before its one program run, so no two of its tests may name the same file with different text. Version 1.5 (stage 5): floor 3's six tier 7 challenges join the table, the three elites' behavior checks carrying the spec's why lines; the bugs' intros are checked with the bugs in Task 7, where they land. Version 1.6 (stage 5, Task 12 fix round 1): floor 3's elites cost 5 a miss and the Memory Leak's rounds 4, the tuned numbers. Version 1.7 (stage 6, Task 6): no two tests of a printed-output challenge may name the same file at all, even with the same text, and the Golem's and the Leak's comprehension rules name their entry functions, as every named recursion or comprehension rule must.
 */
import { expect, test } from 'vitest'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { CHALLENGE_RULES } from '../../src/challenges/rules.ts'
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
  'toad-flies': { tier: 6, bug: 'typeErrorToad', entry: 'function', damageOnFail: 6, behaviorChecks: [{ kind: 'usesTry' }] },
  'creep-grow': { tier: 5, bug: 'scopeCreep', entry: 'function', damageOnFail: 6, behaviorChecks: [{ kind: 'noGlobal' }] },
  'spider-eggs': { tier: 4, bug: 'spiderEggs', entry: 'function', damageOnFail: 6, behaviorChecks: [] },
  'hydra-1': { tier: 4, bug: 'spaghettiHydra', entry: 'function', damageOnFail: 7, behaviorChecks: [{ kind: 'usesLoop' }] },
  'hydra-2': {
    tier: 5,
    bug: 'spaghettiHydra',
    entry: 'function',
    damageOnFail: 7,
    behaviorChecks: [
      {
        kind: 'callsFunction',
        caller: 'bites',
        callee: 'bite',
        why: 'Copying the same code into two places is how spaghetti starts. Call bite() instead.',
      },
    ],
  },
  'hydra-3': { tier: 6, bug: 'spaghettiHydra', entry: 'function', damageOnFail: 7, behaviorChecks: [{ kind: 'usesTry' }] },
  'wraith-copies': {
    tier: 7,
    bug: 'recursionWraith',
    entry: 'function',
    damageOnFail: 5,
    behaviorChecks: [{ kind: 'usesRecursion', name: 'copies', why: 'The Wraith only stops for a base case. Make copies() call itself.' }],
  },
  'golem-parts': {
    tier: 7,
    bug: 'boilerplateGolem',
    entry: 'function',
    damageOnFail: 5,
    behaviorChecks: [
      {
        kind: 'usesComprehension',
        name: 'loud_parts',
        why: "That works, but it's the boilerplate the Golem is made of. Build the list in one line with [... for part in parts if ...].",
      },
    ],
  },
  'ghost-lines': {
    tier: 7,
    bug: 'danglingFileGhost',
    entry: 'function',
    damageOnFail: 5,
    behaviorChecks: [{ kind: 'usesWith', why: 'The file is still open when the function returns. A with block closes it for you.' }],
  },
  'leak-1': {
    tier: 7,
    bug: 'memoryLeak',
    entry: 'function',
    damageOnFail: 4,
    behaviorChecks: [{ kind: 'usesWith', why: 'Leave a file open and the leak rises. A with block closes it however the function ends.' }],
  },
  'leak-2': {
    tier: 7,
    bug: 'memoryLeak',
    entry: 'function',
    damageOnFail: 4,
    behaviorChecks: [{ kind: 'usesComprehension', name: 'still_used', why: 'Every extra line is more for the leak to fill. Build the list in one line with [... for name in objects if ...].' }],
  },
  'leak-3': {
    tier: 7,
    bug: 'memoryLeak',
    entry: 'function',
    damageOnFail: 4,
    behaviorChecks: [
      {
        kind: 'usesRecursion',
        name: 'count_leaks',
        why: 'Boxes hold boxes to any depth, so no fixed number of loops reaches the bottom. Make count_leaks() call itself on each inner list.',
      },
    ],
  },
}

/** Floor 3's six challenges, which spec section 3 sets at tier 7. */
const FLOOR_3_IDS = ['wraith-copies', 'golem-parts', 'ghost-lines', 'leak-1', 'leak-2', 'leak-3']

/** Challenges whose input can never be empty, with the reason, so the empty-list rule skips them. */
const NO_EMPTY_INPUT: Record<string, string> = {
  'spider-eggs': 'a nest always holds at least one egg, so an empty list has no last item to return',
}

const ALL = Object.entries(PYTHON_CHALLENGES)
const DASHES = /[\u2013\u2014]/

// Lists the file names that more than one of a challenge's value tests write, with the same text or not.
function sharedFiles(challenge: Challenge): string[] {
  const seen = new Set<string>()
  const shared: string[] = []
  for (const valueTest of challenge.valueTests) {
    for (const name of Object.keys(valueTest.files ?? {})) {
      if (seen.has(name) && !shared.includes(name)) shared.push(name)
      seen.add(name)
    }
  }
  return shared
}

// Lists every string in a challenge that the player reads.
function playerStrings(challenge: Challenge): string[] {
  const checkWhys = challenge.behaviorChecks.flatMap((check) => (check.why === undefined ? [] : [check.why]))
  return [challenge.prompt, challenge.hints.syntax, challenge.hints.full, ...challenge.wrongAnswers.map((wrong) => wrong.why), ...checkWhys]
}

// Checks that the seven first-playable challenges, the six floor 2 challenges and the six floor 3 challenges are present and nothing else.
test('PYTHON_CHALLENGES holds exactly the nineteen expected ids', () => {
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

// Checks a function that takes a number has a zero test and one that takes a list has an empty-list test, unless its input can't be empty.
test.each(ALL)('%s tests zero or an empty list where its input allows it', (key, challenge) => {
  const firstArgs = challenge.valueTests.flatMap((valueTest) => ('args' in valueTest ? [valueTest.args[0]] : []))
  if (firstArgs.some((arg) => typeof arg === 'number')) expect(firstArgs).toContain(0)
  if (firstArgs.some((arg) => Array.isArray(arg)) && NO_EMPTY_INPUT[key] === undefined) expect(firstArgs).toContainEqual([])
})

// Checks the spider's list round tests lists of length 1, 3 and 5, as spec section 2 sets.
test('spider-eggs tests lists of length 1, 3 and 5', () => {
  const lengths = PYTHON_CHALLENGES['spider-eggs'].valueTests.flatMap((valueTest) =>
    'args' in valueTest && Array.isArray(valueTest.args[0]) ? [valueTest.args[0].length] : [],
  )
  expect(lengths).toEqual([1, 3, 5])
})

// Checks the reference and wrong answers are complete programs, and function ones define the entry function at the top level.
test.each(ALL)('%s has a runnable-shaped reference and at least one wrong answer', (_key, challenge) => {
  const programs = [challenge.reference, ...challenge.wrongAnswers.map((wrong) => wrong.code)]
  expect(challenge.wrongAnswers.length).toBeGreaterThanOrEqual(1)
  for (const code of programs) expect(code.trim().length).toBeGreaterThan(0)
  if (challenge.entry.kind === 'function') {
    const def = new RegExp(`^def ${challenge.entry.name}\\(`, 'm')
    for (const code of programs) expect(code, code).toMatch(def)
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

// Checks hydra-2's callsFunction check and its copied-code wrong answer both carry the exact why line spec section 2 gives.
test('hydra-2 names the spaghetti why line for copying bite', () => {
  const why = 'Copying the same code into two places is how spaghetti starts. Call bite() instead.'
  expect(PYTHON_CHALLENGES['hydra-2'].behaviorChecks[0].why).toBe(why)
  expect(PYTHON_CHALLENGES['hydra-2'].wrongAnswers[0].why).toBe(why)
})

// Checks the rules table has exactly the full challenges' ids, each with the same tier, speaker, damage, value test count and behavior check count.
test('rulesMatchFullChallenges', () => {
  expect(Object.keys(CHALLENGE_RULES).sort()).toEqual(Object.keys(PYTHON_CHALLENGES).sort())
  for (const challenge of Object.values(PYTHON_CHALLENGES)) {
    expect(CHALLENGE_RULES[challenge.id], challenge.id).toEqual({
      id: challenge.id,
      tier: challenge.tier,
      bug: challenge.bug,
      damageOnFail: challenge.damageOnFail,
      tests: challenge.valueTests.length,
      behaviors: challenge.behaviorChecks.length,
    })
  }
})

// Checks that no printed-output challenge has two tests writing the same file name, since all of them are written before its one program run and the later one would win.
test("no printed-output challenge's tests share a file name", () => {
  const printed = ALL.filter(([, challenge]) => challenge.entry.kind === 'stdout')
  expect(printed.length).toBeGreaterThan(0)
  for (const [id, challenge] of printed) expect(sharedFiles(challenge), id).toEqual([])
})

// Checks that the shared-name finder names a file two tests both write, whether its text differs or not, and passes names used once.
test('sharedFiles finds a file name two tests both write', () => {
  const base = PYTHON_CHALLENGES['spider-range']
  const shared: Challenge = {
    ...base,
    valueTests: [
      { stdout: 'a', files: { 'log.txt': 'one', 'same.txt': 'x', 'a.txt': 'a' } },
      { stdout: 'b', files: { 'log.txt': 'two', 'same.txt': 'x', 'b.txt': 'b' } },
    ],
  }
  expect(sharedFiles(shared)).toEqual(['log.txt', 'same.txt'])
})

// Checks that every rule naming a function names the challenge's own entry, so the rule looks where the answer runs.
test('named recursion and comprehension rules name the entry function', () => {
  for (const challenge of Object.values(PYTHON_CHALLENGES)) {
    for (const check of challenge.behaviorChecks) {
      if (check.kind !== 'usesRecursion' && check.kind !== 'usesComprehension') continue
      expect(challenge.entry.kind, challenge.id).toBe('function')
      expect(check.name, challenge.id).toBe(challenge.entry.kind === 'function' ? challenge.entry.name : undefined)
    }
  }
})

// Checks floor 3's six challenge ids exist, each at tier 7 in both the full challenges and the rules table.
test('floor 3 challenges exist at tier 7', () => {
  for (const id of FLOOR_3_IDS) {
    expect(PYTHON_CHALLENGES[id], id).toBeDefined()
    expect(PYTHON_CHALLENGES[id].tier, id).toBe(7)
    expect(CHALLENGE_RULES[id]?.tier, id).toBe(7)
  }
})

// Checks the Memory Leak's recursion round tests a box nested three levels deep, as spec section 3 sets.
test('leak-3 tests a box three levels deep', () => {
  // Returns how many lists deep a value goes: 0 for a plain value, 1 for a flat list.
  function depth(value: unknown): number {
    return Array.isArray(value) ? 1 + Math.max(0, ...value.map(depth)) : 0
  }
  const depths = PYTHON_CHALLENGES['leak-3'].valueTests.flatMap((valueTest) => ('args' in valueTest ? [depth(valueTest.args[0])] : []))
  expect(Math.max(...depths)).toBeGreaterThanOrEqual(3)
})

// Checks each file round writes the file its tests name, so no test opens a file that isn't there.
test.each(['ghost-lines', 'leak-1'])('%s writes the file each test opens', (id) => {
  for (const valueTest of PYTHON_CHALLENGES[id].valueTests) {
    if (!('args' in valueTest)) continue
    expect(Object.keys(valueTest.files ?? {})).toEqual([valueTest.args[0]])
  }
})
