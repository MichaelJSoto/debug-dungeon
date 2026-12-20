/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: Checks the Rubber Duck's note for a failed typed round: the quoted line, the longer hand-written words with Python's names and values filled in, the first failed test, and the known mistake matched on results alone.
 * Decision: duckNote is a pure function of a round's result, the player's code, the challenge and the fingerprints, so these tests build results by hand, shaped like the ones real Pyodide gave (tests/python/fingerprints.test.ts runs the real ones). Cases with no line number, a line past the end of the code and a custom exception are here because a note must never read "line null" or quote an empty line.
 */
import { expect, test } from 'vitest'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import { DUCK_LINES, closestName, definedNames, duckNote, fingerprintOf } from '../../src/runner/duck.ts'
import type { DuckNote, Fingerprints } from '../../src/runner/duck.ts'

/** A challenge any error case can use; the Duck's error words don't depend on which one. */
const T1 = PYTHON_CHALLENGES['tutorial-t1']

/** No known mistakes, for cases that aren't about them. */
const NONE: Fingerprints = {}

// Builds an error result the way the harness reports one: one failed test row that got the error's name.
function errorResult(name: string, line: number | null, message: string): RoundResult {
  return {
    status: 'error',
    tests: [{ label: "add_bonus('5')", passed: false, expected: '8', got: name }],
    behavior: [],
    error: { name, line, message, plain: 'the free line' },
    stdout: '',
  }
}

// Joins every part of a note into one text, to search it.
function noteText(note: DuckNote | null): string {
  if (note === null) return ''
  const first = note.firstFailure
  return [note.quote?.code ?? '', note.explain, first ? `${first.input} ${first.got} ${first.expected} ${first.who}` : '', note.knownMistake ?? ''].join('\n')
}

/** A two-line answer that reads totl where it defined total. */
const TYPO = ['total = 3', 'def add_bonus(points):', '    return totl + 3'].join('\n')

// Checks the note quotes the player's own line, with its number, exactly as they wrote it.
test('quotesTheLinePythonStoppedOn', () => {
  const note = duckNote(errorResult('NameError', 3, "name 'totl' is not defined"), TYPO, T1, NONE)
  expect(note?.quote).toEqual({ line: 3, code: '    return totl + 3' })
})

// Checks a NameError names the missing name and the closest name the code does define, and says nothing of a closest name when none is close.
test('nameErrorNamesTheMissingNameAndClosestDefined', () => {
  const note = duckNote(errorResult('NameError', 3, "name 'totl' is not defined"), TYPO, T1, NONE)!
  expect(note.explain).toContain('totl')
  expect(note.explain).toContain('total')
  const far = duckNote(errorResult('NameError', 3, "name 'zebra' is not defined"), TYPO, T1, NONE)!
  expect(far.explain).toContain('zebra')
  expect(far.explain).not.toContain('total')
  const later = duckNote(errorResult('NameError', 1, "name 'total' is not defined"), ['print(total)', 'total = 3'].join('\n'), T1, NONE)!
  expect(later.explain).toContain(DUCK_LINES['NameError.later'].replace('{name}', 'total'))
})

// Checks the closest name scan reads definitions only (assignments, defs, parameters, loops, with, imports), never strings, comments or attributes.
test('definedNamesFindsOnlyWhatTheCodeDefines', () => {
  const code = [
    'import math',
    'from os import path as p',
    '# hidden = 1',
    'label = "secret = 2"',
    'a, (b, c) = 1, (2, 3)',
    'count += 1',
    'player.hp = 4',
    'items[index] = 5',
    'def score(first, second=2, *rest, key: int = 3, **more):',
    '    for i, part in enumerate(rest):',
    '        pass',
    '    with open(first) as handle:',
    '        pass',
    '    loud = [w.upper() for w in rest if (n := len(w))]',
    '    f = lambda q, r: q',
    'class Box:',
    '    pass',
  ].join('\n')
  const names = definedNames(code)
  for (const name of ['math', 'p', 'label', 'a', 'b', 'c', 'count', 'score', 'first', 'second', 'rest', 'key', 'more', 'i', 'part', 'handle', 'loud', 'w', 'n', 'f', 'q', 'r', 'Box']) {
    expect(names, name).toContain(name)
  }
  for (const name of ['hidden', 'secret', 'hp', 'index', 'player', 'items', 'int', 'upper']) {
    expect(names, name).not.toContain(name)
  }
})

// Checks the closest name is the nearest within two edits (never all of a short name) or a shared start, and nothing otherwise.
test('closestNamePicksTheNearestWithinTheCap', () => {
  expect(closestName('totl', ['count', 'total', 'tots'])).toBe('total')
  expect(closestName('y', ['x'])).toBeNull()
  expect(closestName('tot', ['total_score'])).toBe('total_score')
  expect(closestName('banana', ['apple'])).toBeNull()
  expect(closestName('total', ['total'])).toBeNull()
})

// Checks a ValueError from int() or float() names the value Python couldn't turn into a number.
test('valueErrorNamesTheValue', () => {
  const note = duckNote(errorResult('ValueError', 2, "invalid literal for int() with base 10: 'lots'"), 'def add_bonus(p):\n    return int("lots")', T1, NONE)!
  expect(note.explain).toContain("'lots'")
  const floaty = duckNote(errorResult('ValueError', 2, "could not convert string to float: 'lots'"), 'def add_bonus(p):\n    return float("lots")', T1, NONE)!
  expect(floaty.explain).toContain("'lots'")
})

// Checks each error the free notes don't cover gets its own line with Python's names filled in, never the general line.
test('hasLinesForTheNewErrors', () => {
  const cases: [string, string, string][] = [
    ['RecursionError', 'maximum recursion depth exceeded', 'base case'],
    ['KeyError', "'hp'", "'hp'"],
    ['AttributeError', "'str' object has no attribute 'upper2'", 'upper2'],
    ['UnboundLocalError', "cannot access local variable 'y' where it is not associated with a value", 'y'],
    ['FileNotFoundError', "[Errno 44] No such file or directory: 'nope.txt'", "'nope.txt'"],
    ['StopIteration', '', 'next()'],
  ]
  const general = duckNote(errorResult('Exception', 2, 'x'), 'def add_bonus(p):\n    raise Exception("x")', T1, NONE)!.explain
  const seen = new Set<string>()
  for (const [name, message, filled] of cases) {
    const note = duckNote(errorResult(name, 2, message), 'def add_bonus(p):\n    return p', T1, NONE)!
    expect(note.explain, name).toContain(filled)
    expect(note.explain, name).not.toBe(general)
    expect(DUCK_LINES[name], name).toBeDefined()
    seen.add(note.explain)
  }
  expect(seen.size).toBe(cases.length)
})

// Checks the errors the free notes cover get a longer Duck line each.
test('everyFreeNoteErrorHasALongerDuckLine', () => {
  for (const name of ['SyntaxError', 'IndentationError', 'NameError', 'TypeError', 'ValueError', 'IndexError', 'ZeroDivisionError']) {
    expect(DUCK_LINES[name], name).toBeDefined()
    const note = duckNote(errorResult(name, 2, 'something'), 'def add_bonus(p):\n    return p', T1, NONE)!
    expect(note.explain.length, name).toBeGreaterThan(120)
  }
})

// Checks an error with no line number gives no quote and words that never say null or point at a line (Review Focus 3).
test('noLineGivesGeneralWordsNeverNull', () => {
  for (const name of ['SyntaxError', 'NameError', 'Exception', 'RecursionError']) {
    const note = duckNote(errorResult(name, null, "name 'q' is not defined"), 'def add_bonus(p):\n    return q', T1, NONE)!
    expect(note.quote, name).toBeUndefined()
    expect(note.explain, name).not.toMatch(/null|undefined|this line/i)
    expect(note.explain.trim().length, name).toBeGreaterThan(0)
  }
  const pastEnd = duckNote(errorResult('SyntaxError', 3, 'expected an indented block'), 'def add_bonus(p):', T1, NONE)!
  expect(pastEnd.quote).toBeUndefined()
  const blank = duckNote(errorResult('SyntaxError', 2, 'invalid syntax'), 'x = (1 +\n   \n', T1, NONE)!
  expect(blank.quote).toBeUndefined()
  expect(noteText(blank)).not.toMatch(/null|undefined/)
})

// Checks a custom exception gets the general line, which names the error and its message and says to read the last line first, with or without a line number.
test('customExceptionGetsTheGeneralLine', () => {
  const code = 'def add_bonus(p):\n    raise Exception("x")'
  const withLine = duckNote(errorResult('Exception', 2, 'x'), code, T1, NONE)!
  expect(withLine.quote).toEqual({ line: 2, code: '    raise Exception("x")' })
  expect(withLine.explain).toContain('Exception')
  expect(withLine.explain).toContain('last line')
  const noLine = duckNote(errorResult('Exception', null, 'x'), code, T1, NONE)!
  expect(noLine.quote).toBeUndefined()
  expect(noLine.explain).toContain('last line')
  expect(noLine.explain).not.toMatch(/null/)
  const quiet = duckNote(errorResult('Exception', 2, ''), code, T1, NONE)!
  expect(quiet.explain).not.toContain('Exception: .')
})

// Checks a run that failed a test without an error shows the first failed test: its input, what the code gave and what the bug wanted.
test('failedTestShowsFirstFailure', () => {
  const golem = PYTHON_CHALLENGES['golem-parts']
  const result: RoundResult = {
    status: 'failed',
    tests: [
      { label: 'loud_parts([])', passed: true, expected: '[]', got: '[]' },
      { label: "loud_parts(['arm', '', 'leg'])", passed: false, expected: "['ARM', 'LEG']", got: "['ARM', '', 'LEG']" },
      { label: "loud_parts(['', ''])", passed: false, expected: '[]', got: "['', '']" },
    ],
    behavior: [{ kind: 'usesComprehension', passed: true }],
    stdout: '',
  }
  const note = duckNote(result, 'def loud_parts(parts):\n    return [p.upper() for p in parts]', golem, NONE)!
  expect(note.quote).toBeUndefined()
  expect(note.firstFailure).toEqual({ input: "['arm', '', 'leg']", got: "['ARM', '', 'LEG']", expected: "['ARM', 'LEG']", who: 'the Boilerplate Golem' })
  expect(note.explain.length).toBeGreaterThan(0)
  const tutorial = PYTHON_CHALLENGES['tutorial-t3']
  const printed: RoundResult = { status: 'failed', tests: [{ label: 'output', passed: false, expected: '1\n2\n3', got: '1\n2' }], behavior: [{ kind: 'usesLoop', passed: true }], stdout: '1\n2\n' }
  expect(duckNote(printed, 'print(1)\nprint(2)', tutorial, NONE)!.firstFailure).toEqual({ input: '', got: '1\n2', expected: '1\n2\n3', who: 'the senior dev' })
})

// Checks a run whose only failure is a behavior rule names that rule in plain words and shows no failed test.
test('failedRuleNamesTheRule', () => {
  const golem = PYTHON_CHALLENGES['golem-parts']
  const result: RoundResult = {
    status: 'failed',
    tests: golem.valueTests.map((_, i) => ({ label: `t${i}`, passed: true, expected: 'x', got: 'x' })),
    behavior: [{ kind: 'usesComprehension', passed: false }],
    stdout: '',
  }
  const note = duckNote(result, 'def loud_parts(parts):\n    return parts', golem, NONE)!
  expect(note.firstFailure).toBeUndefined()
  expect(note.explain).toContain('Uses a comprehension')
})

// Checks the known mistake comes from results alone (any code text) and the first wrong answer wins when two share results.
test('matchingResultsGiveTheKnownMistake', () => {
  const wraith = PYTHON_CHALLENGES['wraith-copies']
  const loop: RoundResult = {
    status: 'failed',
    tests: wraith.valueTests.map((_, i) => ({ label: `copies(${i})`, passed: true, expected: '1', got: '1' })),
    behavior: [{ kind: 'usesRecursion', passed: false }],
    stdout: '',
  }
  const prints: Fingerprints = {
    'wraith-copies': [
      { results: 'tests:0 behavior:1 error:RecursionError', why: 'first why' },
      { results: fingerprintOf(loop), why: 'loop why' },
      { results: fingerprintOf(loop), why: 'later why' },
    ],
  }
  expect(fingerprintOf(loop)).toBe('tests:11111 behavior:0 error:')
  const code = 'def copies(size):\n    n = 1\n    while size > 1:\n        size = size // 2\n        n = n + 1\n    return n'
  expect(duckNote(loop, code, wraith, prints)!.knownMistake).toBe('loop why')
  expect(duckNote(loop, 'something else entirely', wraith, prints)!.knownMistake).toBe('loop why')
  const other: RoundResult = { ...loop, behavior: [{ kind: 'usesRecursion', passed: true }], tests: [...loop.tests.slice(0, 4), { ...loop.tests[4], passed: false }] }
  expect(duckNote({ ...other, status: 'failed' }, code, wraith, prints)!.knownMistake).toBeUndefined()
  expect(duckNote(loop, code, PYTHON_CHALLENGES['golem-parts'], prints)!.knownMistake).toBeUndefined()
})

// Checks the Duck has nothing to say for a pass, a timeout or a blocked import, which have their own words.
test('noNoteForPassTimeoutOrBlocked', () => {
  const base: RoundResult = { status: 'passed', tests: [], behavior: [], stdout: '' }
  expect(duckNote(base, '', T1, NONE)).toBeNull()
  expect(duckNote({ ...base, status: 'timeout' }, '', T1, NONE)).toBeNull()
  expect(duckNote({ ...errorResult('ImportError', 1, 'blocked'), status: 'blocked' }, 'import os', T1, NONE)).toBeNull()
})

// Checks no Duck line has an em dash, a null or a blank, and each fills only the names it was made for.
test('duckLinesAreCleanWords', () => {
  for (const [key, line] of Object.entries(DUCK_LINES)) {
    expect(line, key).not.toMatch(/\u2014|null|undefined/)
    expect(line.trim().length, key).toBeGreaterThan(20)
  }
})

// Checks a string left open at the end of a line doesn't swallow the next line, so names on later lines are still found.
test('definedNamesSurvivesAnUnclosedString', () => {
  expect(definedNames('label = "oops\ncount = 1\n"""doc\nhidden = 2"""\nlast = 3')).toEqual(['label', 'count', 'last'])
})
