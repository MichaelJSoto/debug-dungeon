/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.7
 * Intent: Proves every Python challenge in real Python: its reference passes and every listed wrong answer fails or errors, and floor 2's wrong answers fail for the reason their why line names.
 * Decision: One Pyodide instance is loaded for the whole file and every challenge runs through runChallenge, the same path the game uses, so a weak test set shows up here and is fixed in the challenge data. The reasons live in this file, by challenge id and wrong answer position, so the challenge data stays the shape the game reads. Version 1.4 (stage 5): floor 3's wrong answers join the reasons table, and the three tier 7 checks are proved on the edges a player could slip through: a self call hidden in a nested def or lambda, a plain loop in place of a comprehension, and the word with in a comment or a string. Version 1.5 (stage 5 fix round 1): any with statement counts as using with, so a with around a file opened on the line before passes, since it still closes the file. Version 1.6 (stage 5 leftovers): usesRecursion passes recursion through a helper (f calls g, which calls f) and a helper that calls itself, and still fails a looping helper and a recursive function the entry never calls; the Memory Leak's last round passes with a helper called from a generator expression. Version 1.7 (stage 6, Task 6): the comprehension rule names its function, so a comprehension in a helper the Golem's loud_parts never calls fails it, one in a helper it calls or in loud_parts itself passes, and a rule with no name still passes any comprehension.
 */
import { beforeAll, describe, expect, test } from 'vitest'
import { loadPyodide } from 'pyodide'
import type { PyodideInterface } from 'pyodide'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { runChallenge } from '../../src/runner/harness.ts'
import type { Challenge } from '../../src/challenges/types.ts'

let py: PyodideInterface

/** How a wrong answer must be caught: a named Python error, a value test that fails, or one behavior check that fails while every value test passes. */
type Reason = { error: string } | { failsTest: true } | { failsBehavior: string }

/** The reason each floor 2 wrong answer names in its why line, in wrong answer order. */
const REASONS: Record<string, Reason[]> = {
  'toad-flies': [{ error: 'TypeError' }, { error: 'ValueError' }, { failsTest: true }],
  'creep-grow': [{ failsTest: true }, { failsBehavior: 'noGlobal' }],
  'spider-eggs': [{ error: 'IndexError' }, { error: 'IndexError' }],
  'hydra-1': [{ failsTest: true }, { failsTest: true }],
  'hydra-2': [{ failsBehavior: 'callsFunction' }, { failsTest: true }],
  'hydra-3': [{ error: 'ValueError' }, { failsTest: true }],
  'wraith-copies': [{ error: 'RecursionError' }, { failsBehavior: 'usesRecursion' }, { failsTest: true }],
  'golem-parts': [{ failsBehavior: 'usesComprehension' }, { failsTest: true }],
  'ghost-lines': [{ failsBehavior: 'usesWith' }, { failsTest: true }],
  'leak-1': [{ failsBehavior: 'usesWith' }, { failsTest: true }, { error: 'IndexError' }],
  'leak-2': [{ failsBehavior: 'usesComprehension' }, { failsTest: true }],
  'leak-3': [{ failsTest: true }, { failsTest: true }],
}

/** A copies() whose only self call sits in a nested def and a lambda, so copies itself never recurses. */
const COPIES_IN_NESTED_DEF = [
  'def copies(size):',
  '    def helper(n):',
  '        return copies(n)',
  '    later = lambda n: copies(n)',
  '    count = 1',
  '    while size > 1:',
  '        size //= 2',
  '        count += 1',
  '    return count',
].join('\n')

/** A copies() that recurses for real, calling itself directly in its own body, to show that plain recursion passes the rule. */
const COPIES_RECURSES = ['def copies(size):', '    if size <= 1:', '        return 1', '    return 1 + copies(size // 2)'].join('\n')

/** A copies() that recurses through a helper: copies calls split, which calls copies again. */
const COPIES_THROUGH_HELPER = [
  'def copies(size):',
  '    if size <= 1:',
  '        return 1',
  '    return split(size)',
  '',
  'def split(size):',
  '    return 1 + copies(size // 2)',
].join('\n')

/** A copies() that hands the work to a helper which calls itself. */
const COPIES_RECURSIVE_HELPER = [
  'def copies(size):',
  '    return count_from(size)',
  '',
  'def count_from(n):',
  '    if n <= 1:',
  '        return 1',
  '    return 1 + count_from(n // 2)',
].join('\n')

/** A copies() whose helper only loops, so nothing recurses even though copies calls another function. */
const COPIES_LOOPING_HELPER = [
  'def copies(size):',
  '    return 1 + halvings(size)',
  '',
  'def halvings(n):',
  '    count = 0',
  '    while n > 1:',
  '        n //= 2',
  '        count += 1',
  '    return count',
].join('\n')

/** A looping copies() next to a recursive function it never calls, which must not lend copies its recursion. */
const COPIES_BESIDE_UNUSED_RECURSION = [
  'def deeper(n):',
  '    return deeper(n - 1) if n > 0 else 0',
  '',
  'def copies(size):',
  '    count = 1',
  '    while size > 1:',
  '        size //= 2',
  '        count += 1',
  '    return count',
].join('\n')

/** A count_leaks() that recurses through a helper called from a generator expression. */
const LEAKS_THROUGH_HELPER = [
  'def count_leaks(box):',
  '    return sum(count_in(item) for item in box)',
  '',
  'def count_in(item):',
  '    if isinstance(item, list):',
  '        return count_leaks(item)',
  '    return 1 if item == "leak" else 0',
].join('\n')

/** A loud_parts() that builds the list with a plain for loop and the word comprehension only in a comment and a string. */
const PARTS_LOOP_NAMED = [
  'def loud_parts(parts):',
  '    # [part.upper() for part in parts if part] would be a comprehension',
  '    note = "[p for p in parts]"',
  '    loud = []',
  '    for part in parts:',
  '        if part != "":',
  '            loud.append(part.upper())',
  '    return loud',
].join('\n')

/** A loud_parts() written with a generator expression handed to list(), which is a comprehension too. */
const PARTS_GENERATOR = ['def loud_parts(parts):', '    return list(part.upper() for part in parts if part != "")'].join('\n')

/** A looping loud_parts() next to a comprehension in a helper it never calls, which must not lend loud_parts its comprehension. */
const PARTS_LOOP_BESIDE_UNUSED_COMPREHENSION = [
  'def shout_all(parts):',
  '    return [part.upper() for part in parts]',
  '',
  'def loud_parts(parts):',
  '    loud = []',
  '    for part in parts:',
  '        if part != "":',
  '            loud.append(part.upper())',
  '    return loud',
].join('\n')

/** A loud_parts() that hands the work to a helper whose body builds the list with a comprehension. */
const PARTS_THROUGH_HELPER = [
  'def loud_parts(parts):',
  '    return keep_loud(parts)',
  '',
  'def keep_loud(parts):',
  '    return [part.upper() for part in parts if part != ""]',
].join('\n')

/** A count_lines() that says with only in a comment and a string, and leaves its file open. */
const WITH_ONLY_IN_TEXT = [
  'def count_lines(path):',
  '    # with open(path) as f: would close it',
  '    note = "with open(path) as f:"',
  '    f = open(path)',
  '    return len(f.readlines())',
].join('\n')

/** A count_lines() whose with block holds a file opened on the line before; the with still closes it, so it counts as using with. */
const WITH_NO_OPEN = ['def count_lines(path):', '    f = open(path)', '    with f:', '        return len(f.readlines())'].join('\n')

// Loads Pyodide once from node_modules before any challenge runs.
beforeAll(async () => {
  py = await loadPyodide()
}, 60_000)

describe.each(Object.values(PYTHON_CHALLENGES))('$id', (challenge) => {
  // Checks that the reference answer passes every value test and behavior check.
  test('reference passes', async () => {
    const result = await runChallenge(py, challenge, challenge.reference)
    expect(result.error).toBeUndefined()
    expect(result.status).toBe('passed')
    expect(result.tests.length).toBe(challenge.valueTests.length)
    expect(result.tests.every((t) => t.passed)).toBe(true)
    expect(result.behavior).toEqual(challenge.behaviorChecks.map((c) => ({ kind: c.kind, passed: true, ...(c.why === undefined ? {} : { why: c.why }) })))
  })

  // Checks that each listed wrong answer is caught, by a failed test or an error.
  test.each(challenge.wrongAnswers.map((w, i) => ({ i, code: w.code })))('wrong answer $i is caught', async ({ code }) => {
    const result = await runChallenge(py, challenge, code)
    expect(['failed', 'error']).toContain(result.status)
  })
})

describe.each(Object.entries(REASONS))('%s wrong answers', (id, reasons) => {
  // Checks the reasons table lists one reason for every wrong answer the challenge has.
  test('every wrong answer has a reason', () => {
    expect(PYTHON_CHALLENGES[id].wrongAnswers).toHaveLength(reasons.length)
  })

  // Checks each wrong answer is caught for the reason its why line names, not by some other accident.
  test.each(reasons.map((reason, i) => ({ i, reason })))('wrong answer $i fails for its named reason', async ({ i, reason }) => {
    const challenge = PYTHON_CHALLENGES[id]
    const result = await runChallenge(py, challenge, challenge.wrongAnswers[i].code)
    if ('error' in reason) {
      expect(result.status).toBe('error')
      expect(result.error?.name).toBe(reason.error)
    } else if ('failsTest' in reason) {
      expect(result.error).toBeUndefined()
      expect(result.status).toBe('failed')
      expect(result.tests.some((t) => !t.passed)).toBe(true)
    } else {
      expect(result.error).toBeUndefined()
      expect(result.status).toBe('failed')
      expect(result.tests.length).toBe(challenge.valueTests.length)
      expect(result.tests.every((t) => t.passed)).toBe(true)
      expect(result.behavior.filter((b) => !b.passed).map((b) => b.kind)).toEqual([reason.failsBehavior])
    }
  })
})

describe('tier 7 behavior checks', () => {
  // Returns whether each behavior check passed for one round, by kind.
  async function checks(id: string, code: string): Promise<Record<string, boolean>> {
    const result = await runChallenge(py, PYTHON_CHALLENGES[id], code)
    return Object.fromEntries(result.behavior.map((b) => [b.kind, b.passed]))
  }

  // Checks usesRecursion fails a copies() whose only self call is inside a nested def or lambda, and passes one that calls itself in its own body.
  test('usesRecursionIgnoresANestedDef', async () => {
    const nested = await runChallenge(py, PYTHON_CHALLENGES['wraith-copies'], COPIES_IN_NESTED_DEF)
    expect(nested.tests.every((t) => t.passed)).toBe(true)
    expect(nested.behavior.map((b) => b.passed)).toEqual([false])
    expect(nested.status).toBe('failed')
    expect(await checks('wraith-copies', COPIES_RECURSES)).toEqual({ usesRecursion: true })
  })

  // Checks usesRecursion follows calls into the player's other top-level functions: recursion through a helper or inside a helper passes, while a looping helper or a recursive function the entry never calls does not.
  test('usesRecursionFollowsTopLevelHelpers', async () => {
    for (const code of [COPIES_THROUGH_HELPER, COPIES_RECURSIVE_HELPER]) {
      const result = await runChallenge(py, PYTHON_CHALLENGES['wraith-copies'], code)
      expect(result.tests.every((t) => t.passed), code).toBe(true)
      expect(result.status, code).toBe('passed')
    }
    expect(await checks('wraith-copies', COPIES_LOOPING_HELPER)).toEqual({ usesRecursion: false })
    expect(await checks('wraith-copies', COPIES_BESIDE_UNUSED_RECURSION)).toEqual({ usesRecursion: false })
    const leaks = await runChallenge(py, PYTHON_CHALLENGES['leak-3'], LEAKS_THROUGH_HELPER)
    expect(leaks.status).toBe('passed')
  })

  // Checks usesComprehension fails a plain loop even when a comment and a string spell out a comprehension, and passes a generator expression.
  test('usesComprehensionRejectsAPlainLoop', async () => {
    const loop = await runChallenge(py, PYTHON_CHALLENGES['golem-parts'], PARTS_LOOP_NAMED)
    expect(loop.tests.every((t) => t.passed)).toBe(true)
    expect(loop.behavior.map((b) => b.passed)).toEqual([false])
    expect(loop.status).toBe('failed')
    expect(await checks('golem-parts', PARTS_GENERATOR)).toEqual({ usesComprehension: true })
  })

  // Checks the Golem's comprehension rule looks only where loud_parts runs: a comprehension in a helper it never calls fails the rule.
  test('comprehension in an unused helper fails the Golem\'s rule', async () => {
    const result = await runChallenge(py, PYTHON_CHALLENGES['golem-parts'], PARTS_LOOP_BESIDE_UNUSED_COMPREHENSION)
    expect(result.tests.every((t) => t.passed)).toBe(true)
    expect(result.behavior.map((b) => b.passed)).toEqual([false])
    expect(result.status).toBe('failed')
  })

  // Checks a comprehension in a helper that loud_parts calls passes the rule, as recursion through a helper does.
  test('comprehension in a helper the entry calls passes', async () => {
    const result = await runChallenge(py, PYTHON_CHALLENGES['golem-parts'], PARTS_THROUGH_HELPER)
    expect(result.status).toBe('passed')
    expect(await checks('golem-parts', PARTS_THROUGH_HELPER)).toEqual({ usesComprehension: true })
  })

  // Checks a comprehension written in the entry itself passes, for both challenges whose rule names their entry.
  test('comprehension in the entry passes', async () => {
    expect(await checks('golem-parts', PYTHON_CHALLENGES['golem-parts'].reference)).toEqual({ usesComprehension: true })
    expect(await checks('leak-2', PYTHON_CHALLENGES['leak-2'].reference)).toEqual({ usesComprehension: true })
  })

  // Checks a comprehension rule that names no function still passes a comprehension anywhere in the code, as it always has.
  test('a check with no name still passes any comprehension', async () => {
    const golem = PYTHON_CHALLENGES['golem-parts']
    const anywhere: Challenge = { ...golem, behaviorChecks: [{ kind: 'usesComprehension' }] }
    const result = await runChallenge(py, anywhere, PARTS_LOOP_BESIDE_UNUSED_COMPREHENSION)
    expect(result.behavior).toEqual([{ kind: 'usesComprehension', passed: true }])
    expect(result.status).toBe('passed')
  })

  // Checks usesWith fails code that only says with in a comment or a string, and passes any with statement: one around a file opened earlier, and the reference.
  test('usesWithNeedsAWithStatement', async () => {
    expect(await checks('ghost-lines', WITH_ONLY_IN_TEXT)).toEqual({ usesWith: false })
    expect(await checks('ghost-lines', WITH_NO_OPEN)).toEqual({ usesWith: true })
    expect(await checks('ghost-lines', PYTHON_CHALLENGES['ghost-lines'].reference)).toEqual({ usesWith: true })
  })
})

describe('test labels', () => {
  // Checks that function rounds label each test like a Python call, with Python values.
  test('function entries read like a Python call', async () => {
    const sizes = await runChallenge(py, PYTHON_CHALLENGES['tutorial-t2'], PYTHON_CHALLENGES['tutorial-t2'].reference)
    expect(sizes.tests.map((t) => t.label)).toContain('bug_size(15)')
    const live = await runChallenge(py, PYTHON_CHALLENGES['bomb-2'], PYTHON_CHALLENGES['bomb-2'].reference)
    expect(live.tests[0].label).toBe('count_live([True, False, True])')
    expect(live.tests[0].expected).toBe('2')
  })

  // Checks that a stdout round labels its test "output" and shows the printed text on its own lines, as the player would see it.
  test('stdout entries are labelled output', async () => {
    const result = await runChallenge(py, PYTHON_CHALLENGES['tutorial-t3'], PYTHON_CHALLENGES['tutorial-t3'].reference)
    expect(result.tests).toEqual([{ label: 'output', passed: true, expected: '1\n2\n3', got: '1\n2\n3' }])
    expect(result.stdout).toBe('1\n2\n3\n')
  })

  // Checks that a text answer is shown with its quotes, so "53" and 53 never look alike.
  test('got uses repr', async () => {
    const challenge = PYTHON_CHALLENGES['tutorial-t1']
    const result = await runChallenge(py, challenge, challenge.wrongAnswers[1].code)
    expect(result.status).toBe('failed')
    expect(result.tests[0]).toEqual({ label: "add_bonus('5')", passed: false, expected: '8', got: "'53'" })
  })
})
