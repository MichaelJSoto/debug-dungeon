/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.4
 * Intent: Checks how the harness reports trouble in the player's code: syntax errors, exceptions, blocked imports, missing functions, runaway output, behavior checks, and recursion that never stops.
 * Decision: A tiny made-up challenge drives most cases so each test isolates one rule, and plainError is checked directly because its lines are also the Rubber Duck's words. Version 1.2 (stage 5): the player's recursion limit is checked from inside the player's own code, at the top level and inside a function the harness calls, and the harness's own limit is read back after the round. Version 1.3 (stage 5): floor 3 teaches recursion, so RecursionError joins the errors that must have a free line of their own, and bottomless recursion must come back with it. Version 1.4 (stage 6, Task 11): an empty def and an empty if (with only a comment under it) get the line that says the block has nothing inside it yet, naming the block and its line, and a body that is there but not indented keeps the spaces line.
 */
import { beforeAll, describe, expect, test } from 'vitest'
import { loadPyodide } from 'pyodide'
import type { PyodideInterface } from 'pyodide'
import type { Challenge } from '../../src/challenges/types.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { plainError, runChallenge } from '../../src/runner/harness.ts'
import { PLAYER_RECURSION_LIMIT } from '../../src/runner/sandboxCore.ts'

let py: PyodideInterface

// Loads Pyodide once from node_modules before any round runs.
beforeAll(async () => {
  py = await loadPyodide()
}, 60_000)

const addBonus = PYTHON_CHALLENGES['tutorial-t1']

/** A small stdout round used to isolate one rule at a time. */
const printHi: Challenge = {
  id: 'test-print-hi',
  tier: 1,
  bug: 'test',
  prompt: 'Print hi.',
  entry: { kind: 'stdout' },
  valueTests: [{ stdout: 'hi' }],
  behaviorChecks: [],
  reference: 'print("hi")',
  wrongAnswers: [],
  hints: { syntax: '', full: '' },
  damageOnFail: 1,
}

/** A stdout round that expects two lines, for how printed text is shown. */
const printTwo: Challenge = { ...printHi, id: 'test-print-two', prompt: 'Print a, then b.', valueTests: [{ stdout: 'a\nb' }], reference: 'print("a")\nprint("b")' }

describe('errors in the player code', () => {
  // Checks that a missing colon is a SyntaxError on line 1, with a plain line for the player.
  test('syntax error on the first line', async () => {
    const result = await runChallenge(py, addBonus, 'def add_bonus(text)\n return 1')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('SyntaxError')
    expect(result.error?.line).toBe(1)
    expect(result.error?.plain).toBe(plainError('SyntaxError'))
  })

  // Checks that a body with the wrong indent reports IndentationError on its own line.
  test('indentation error', async () => {
    const result = await runChallenge(py, addBonus, 'def add_bonus(text):\nreturn 1')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('IndentationError')
    expect(result.error?.line).toBe(2)
  })

  // Checks a body that isn't indented keeps the line about spaces that don't line up, since there is a line to line up.
  test('an unindented body keeps the spaces line', async () => {
    const result = await runChallenge(py, addBonus, 'def add_bonus(text):\nreturn 1')
    expect(result.error?.plain).toBe(plainError('IndentationError', 2))
  })

  // Checks a def with nothing under it says so, rather than talking about spaces that don't line up when nothing is there.
  test('an empty def says it has nothing inside it yet', async () => {
    const result = await runChallenge(py, addBonus, 'def add_bonus(text):\n    ')
    expect(result.error?.name).toBe('IndentationError')
    expect(result.error?.plain).toBe('The def on line 1 has nothing inside it yet. Add a line under it, indented 4 spaces.')
  })

  // Checks an empty if inside a def, followed only by a comment, names the if and its line.
  test('an empty if says it has nothing inside it yet', async () => {
    const result = await runChallenge(py, addBonus, 'def add_bonus(text):\n    if text:\n    # later\n')
    expect(result.error?.plain).toBe('The if on line 2 has nothing inside it yet. Add a line under it, indented 4 spaces.')
  })

  // Checks that an exception raised on line 1 at definition time is reported as the player's line 1.
  test('exception on the first line', async () => {
    const result = await runChallenge(py, printHi, 'raise ValueError("x")')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('ValueError')
    expect(result.error?.line).toBe(1)
    expect(result.error?.message).toBe('x')
    expect(result.error?.plain).not.toBe('')
  })

  // Checks that an exception during a test call points at the line inside the player's function.
  test('exception inside the called function', async () => {
    const result = await runChallenge(py, addBonus, 'def add_bonus(text):\n    total = 3\n    return text + total')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('TypeError')
    expect(result.error?.line).toBe(3)
    expect(result.tests[0]).toMatchObject({ label: "add_bonus('5')", passed: false })
  })

  // Checks that an exception raised from a builtin still reports the player's line, not one inside Python.
  test('exception from a builtin', async () => {
    const result = await runChallenge(py, addBonus, 'def add_bonus(text):\n    return int("five")')
    expect(result.error?.name).toBe('ValueError')
    expect(result.error?.line).toBe(2)
  })

  // Checks that a def with too few parameters points at the player's def line, with advice about the number of values.
  test('def with the wrong number of parameters', async () => {
    const result = await runChallenge(py, addBonus, '# my answer\ndef add_bonus():\n    return 8')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('TypeError')
    expect(result.error?.line).toBe(2)
    expect(result.error?.plain).toMatch(/number of values/)
  })

  // Checks that a def with too many parameters also points at its def line.
  test('def with too many parameters', async () => {
    const result = await runChallenge(py, addBonus, 'def add_bonus(text, extra):\n    return 8')
    expect(result.error?.name).toBe('TypeError')
    expect(result.error?.line).toBe(1)
  })

  // Checks that an error with no line (a null byte Python can't read) gets a plain line that doesn't point at "this line".
  test('error with no line', async () => {
    const result = await runChallenge(py, printHi, 'print("hi")\0')
    expect(result.status).toBe('error')
    expect(result.error?.line).toBeNull()
    expect(result.error?.plain).not.toBe('')
    expect(result.error?.plain).not.toMatch(/this line/i)
  })

  // Checks that a global from one round is gone in the next, because every round gets a fresh namespace.
  test('each round starts with a fresh namespace', async () => {
    await runChallenge(py, printHi, 'leftover = "hi"\nprint(leftover)')
    const result = await runChallenge(py, printHi, 'print(leftover)')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('NameError')
  })
})

/** Python that prints how deep a plain recursion got before Python stopped it with a RecursionError. */
const DEPTH_REACHED = ['def deeper(n):', '    try:', '        return deeper(n + 1)', '    except RecursionError:', '        return n', 'print(deeper(0))'].join('\n')

/** A function round whose one test calls depth() with no values, for how deep a call made by the harness can go. */
const callDepth: Challenge = {
  ...printHi,
  id: 'test-call-depth',
  entry: { kind: 'function', name: 'depth' },
  valueTests: [{ args: [], expected: 0 }],
  reference: 'def depth():\n    return 0',
}

describe('recursion in the player code', () => {
  // Checks that recursion at the top level of the player's code stops just short of the player's limit, not Python's default of 1000.
  test('top-level recursion stops at the player limit', async () => {
    const result = await runChallenge(py, printHi, DEPTH_REACHED)
    const depth = Number(result.stdout.trim())
    expect(depth).toBeLessThan(PLAYER_RECURSION_LIMIT)
    expect(depth).toBeGreaterThan(PLAYER_RECURSION_LIMIT - 20)
  })

  // Checks that a function the harness calls for a value test runs under the player's limit too.
  test('a function the harness calls runs under the player limit', async () => {
    const code = DEPTH_REACHED.replace('print(deeper(0))', 'def depth():\n    return deeper(0)')
    const result = await runChallenge(py, callDepth, code)
    const depth = Number(result.tests[0].got)
    expect(depth).toBeLessThan(PLAYER_RECURSION_LIMIT)
    expect(depth).toBeGreaterThan(PLAYER_RECURSION_LIMIT - 20)
  })

  // Checks that a missing base case is a RecursionError on the player's own line with its own plain line about a base case, and that the harness's own limit is back afterwards.
  test('bottomless recursion is a RecursionError and the harness limit is put back', async () => {
    const before = py.runPython('import sys\nsys.getrecursionlimit()') as number
    const result = await runChallenge(py, printHi, 'def f():\n    return f()\nf()')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('RecursionError')
    expect(result.error?.line).toBe(2)
    expect(result.error?.plain).toBe(plainError('RecursionError', 2))
    expect(result.error?.plain).toMatch(/base case/)
    expect(py.runPython('sys.getrecursionlimit()')).toBe(before)
  })

  // Checks that an exception whose own message recurses forever is still reported as the player's error, instead of breaking the harness.
  test('an exception whose message recurses forever is still reported', async () => {
    const code = 'class Loud(Exception):\n    def __str__(self):\n        return str(self)\nraise Loud()'
    const result = await runChallenge(py, printHi, code)
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('Loud')
    expect(result.error?.line).toBe(4)
    expect(result.error?.message).toBe("<a message that can't be shown>")
  })
})

describe('other outcomes', () => {
  // Checks that the sandbox's blocked-module message maps to status blocked.
  test('blocked import', async () => {
    const result = await runChallenge(py, printHi, `raise ModuleNotFoundError("That module isn't available in the dungeon.")`)
    expect(result.status).toBe('blocked')
    expect(result.error?.line).toBe(1)
  })

  // Checks that an ordinary missing module is a normal error, not a block.
  test('ordinary missing module is an error', async () => {
    const result = await runChallenge(py, printHi, 'import no_such_module_here')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('ModuleNotFoundError')
  })

  // Checks that a missing function of the right name fails with a row that says so, rather than crashing.
  test('missing function', async () => {
    const result = await runChallenge(py, addBonus, 'def add_points(text):\n    return int(text) + 3')
    expect(result.status).toBe('failed')
    expect(result.error).toBeUndefined()
    expect(result.tests).toHaveLength(1)
    expect(result.tests[0].passed).toBe(false)
    expect(result.tests[0].got).toContain('add_bonus')
  })

  // Checks that a space the player can't see keeps the quotes on both sides, so a failed check never looks like a match.
  test('printed text with an unseen space is shown with its quotes', async () => {
    const result = await runChallenge(py, printTwo, 'print("a ")\nprint("b")')
    expect(result.tests).toEqual([{ label: 'output', passed: false, expected: "'a\\nb'", got: "'a \\nb'" }])
  })

  // Checks that long printed output is cut after 10 lines in the test list, so one check never fills the screen.
  test('printed text in the test list stops after 10 lines', async () => {
    const result = await runChallenge(py, printTwo, 'for i in range(50):\n    print(i)')
    expect(result.tests[0].expected).toBe('a\nb')
    expect(result.tests[0].got).toBe('0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n...')
    expect(result.stdout.split('\n')).toHaveLength(51)
  })

  // Checks that a program that prints nothing sends empty text, which the screen shows as "nothing".
  test('no printed text is sent as empty text', async () => {
    const result = await runChallenge(py, printTwo, 'x = 1')
    expect(result.tests).toEqual([{ label: 'output', passed: false, expected: 'a\nb', got: '' }])
  })

  // Checks that output past 10,000 characters stops the round as failed with "Too much output".
  test('too much output', async () => {
    const result = await runChallenge(py, printHi, 'for i in range(100000):\n    try:\n        print("hi")\n    except Exception:\n        pass')
    expect(result.status).toBe('failed')
    expect(result.stdout.length).toBe(10_000)
    expect(JSON.stringify(result.tests)).toContain('Too much output')
  })

  // Checks that right values written the forbidden way still fail the behavior check.
  test('behavior check fails on a library call', async () => {
    const result = await runChallenge(py, PYTHON_CHALLENGES['bomb-2'], 'def count_live(wires):\n    for w in wires:\n        pass\n    return sum(wires)')
    expect(result.status).toBe('failed')
    expect(result.tests.every((t) => t.passed)).toBe(true)
    expect(result.behavior).toEqual([
      { kind: 'usesLoop', passed: true },
      { kind: 'noLibraryCall', passed: false },
    ])
  })
})

describe('plainError', () => {
  const NAMES = ['SyntaxError', 'IndentationError', 'NameError', 'TypeError', 'ValueError', 'IndexError', 'ZeroDivisionError', 'RecursionError']

  // Checks that each named error has its own hand-written line, distinct from the fallback.
  test('each named error has its own line', () => {
    const lines = NAMES.map(plainError)
    expect(new Set(lines).size).toBe(NAMES.length)
    expect(lines).not.toContain(plainError('SomethingElseError'))
    for (const line of lines) expect(line.length).toBeGreaterThan(0)
  })

  // Checks that no line uses an em or en dash, per the copy rules, with or without a line number.
  test('no em or en dashes', () => {
    for (const name of [...NAMES, 'SomethingElseError']) {
      expect(plainError(name)).not.toMatch(/[\u2013\u2014]/)
      expect(plainError(name, null)).not.toMatch(/[\u2013\u2014]/)
    }
  })

  // Checks that every line written for an error with no line number avoids "this line" and stays distinct per error.
  test('lines for errors with no line number', () => {
    const lines = NAMES.map((name) => plainError(name, null))
    expect(new Set(lines).size).toBe(NAMES.length)
    for (const line of [...lines, plainError('SomethingElseError', null)]) {
      expect(line.length).toBeGreaterThan(0)
      expect(line).not.toMatch(/this line/i)
    }
  })

  // Checks that the TypeError line covers a function given a different number of values than its def lists.
  test('TypeError covers a wrong number of values', () => {
    expect(plainError('TypeError')).toMatch(/number of values/)
    expect(plainError('TypeError', null)).toMatch(/number of values/)
  })
})
