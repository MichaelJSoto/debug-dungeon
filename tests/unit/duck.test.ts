/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.6
 * Intent: Checks the Rubber Duck's note for a failed typed round: the quoted line, the longer hand-written words with Python's names and values filled in, the first failed test, and the known mistake matched on results alone.
 * Decision: duckNote is a pure function of a round's result, the player's code, the challenge and the fingerprints, so these tests build results by hand, shaped like the ones real Pyodide gave (tests/python/fingerprints.test.ts runs the real ones). Cases with no line number, a line past the end of the code and a custom exception are here because a note must never read "line null" or quote an empty line. Version 1.1 (stage 5 fix round 1): the fingerprint holds each failing test's got string and a shared fingerprint names no mistake, so the known mistake tests check a different wrong output and a shared entry; new tests hold the wording fixes (general line's first line and cap, float, KeyError without a dictionary, a or an, %, the usual indent, no-line words and a double-quoted file name). Version 1.2 (stage 5, Task 11): a message that already trails off keeps exactly three dots, a cut after a period never shows four, and AttributeError says a value of type X, so a class name is never given a guessed a or an. Version 1.3 (stage 6, Task 6): the Duck names the Golem's missed rule as "loud_parts() uses a comprehension". Version 1.4 (stage 6, Task 7): a name set only in the one-line body after else:, elif, try:, except, finally:, a loop or with is found (and the header before the colon is not), a NameError offers it as the closest name, and a Python message ending in three dots or the single ellipsis character gets no period or dots of the Duck's own after it in any line whose sentence ends just after the message. Version 1.5 (stage 6, Task 11): the TypeError, ValueError and IndexError notes open with Python's own words, and the ZeroDivisionError and RecursionError lines leave out what the free note says. Version 1.6 (stage 6, final review): a name set only inside an if that didn't run is shown to get the NameError later line in its new words, and the older later check fills in every {name} in that line, since it now names the value twice.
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
  expect(later.explain).toContain(DUCK_LINES['NameError.later'].replaceAll('{name}', 'total'))
})

// Checks a name set only inside an if that didn't run gets the later line, which says the value is set inside a branch that may not run.
test('nameErrorSetOnlyInsideAnIfThatDidNotRunGetsTheLaterLine', () => {
  const note = duckNote(errorResult('NameError', 3, "name 'total' is not defined"), 'if False:\n    total = 1\nprint(total)', T1, NONE)!
  expect(note.explain).toContain(
    "Your code does give total a value, but that hadn't run yet when total was read: it is set later, inside an if, else or loop that didn't run, or only inside a different function, which code outside that function can't see.",
  )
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
    expect(note.explain, name).not.toMatch(/null|undefined|this line|this part|the spot Python points at|needed it here/i)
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
  expect(note.explain).toContain('loud_parts() uses a comprehension')
})

// Checks the known mistake comes from results alone (any code text), and a fingerprint two wrong answers share names neither.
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
    ],
  }
  expect(fingerprintOf(loop)).toBe('tests:11111 got:[] behavior:0 error:')
  const code = 'def copies(size):\n    n = 1\n    while size > 1:\n        size = size // 2\n        n = n + 1\n    return n'
  expect(duckNote(loop, code, wraith, prints)!.knownMistake).toBe('loop why')
  expect(duckNote(loop, 'something else entirely', wraith, prints)!.knownMistake).toBe('loop why')
  const other: RoundResult = { ...loop, behavior: [{ kind: 'usesRecursion', passed: true }], tests: [...loop.tests.slice(0, 4), { ...loop.tests[4], passed: false }] }
  expect(duckNote({ ...other, status: 'failed' }, code, wraith, prints)!.knownMistake).toBeUndefined()
  expect(duckNote(loop, code, PYTHON_CHALLENGES['golem-parts'], prints)!.knownMistake).toBeUndefined()
  const shared: Fingerprints = { 'wraith-copies': [...prints['wraith-copies'], { results: fingerprintOf(loop), why: 'later why' }] }
  expect(duckNote(loop, code, wraith, shared)!.knownMistake).toBeUndefined()
})

// Checks a fingerprint holds what each failing test got, so two wrong outputs on a one-test printed round differ and only the matching one names a mistake.
test('differentWrongOutputGetsNoKnownMistake', () => {
  const spider = PYTHON_CHALLENGES['spider-range']
  // Builds a printed-output result that got the given lines.
  const printed = (got: string): RoundResult => ({ status: 'failed', tests: [{ label: 'output', passed: false, expected: '1\n2\n3\n4\n5', got }], behavior: [{ kind: 'usesLoop', passed: true }], stdout: `${got}\n` })
  const prints: Fingerprints = {
    'spider-range': [
      { results: fingerprintOf(printed('0\n1\n2\n3\n4')), why: 'starts at 0' },
      { results: fingerprintOf(printed('1\n2\n3\n4')), why: 'stops at 4' },
    ],
  }
  expect(fingerprintOf(printed('0\n1\n2\n3\n4'))).toBe('tests:0 got:["0\\n1\\n2\\n3\\n4"] behavior:1 error:')
  expect(duckNote(printed('1\n2\n3\n4'), 'for i in range(1, 5):\n    print(i)', spider, prints)!.knownMistake).toBe('stops at 4')
  expect(duckNote(printed('2\n3\n4\n5'), 'for i in range(2, 6):\n    print(i)', spider, prints)!.knownMistake).toBeUndefined()
})

// Checks the general line uses only a custom message's first line, cuts a long one to three dots, and never ends a sentence twice.
test('generalLineTrimsTheMessage', () => {
  const code = 'def add_bonus(p):\n    raise Exception("x")'
  const period = duckNote(errorResult('Exception', 2, 'Out of coffee.'), code, T1, NONE)!.explain
  expect(period).toContain('Exception: Out of coffee. When')
  expect(period).not.toContain('..')
  const lines = duckNote(errorResult('Exception', 2, 'first part\nsecond part'), code, T1, NONE)!.explain
  expect(lines).toContain('Exception: first part... When')
  expect(lines).not.toContain('second part')
  const long = duckNote(errorResult('Exception', 2, 'x'.repeat(500)), code, T1, NONE)!.explain
  expect(long).toContain(`Exception: ${'x'.repeat(120)}... When`)
  expect(long).not.toContain('x'.repeat(121))
  const asked = duckNote(errorResult('Exception', null, 'Why?'), code, T1, NONE)!.explain
  expect(asked).toContain('Exception: Why? When')
  const standIn = duckNote(errorResult('Exception', 2, "<a message that can't be shown>"), code, T1, NONE)!.explain
  expect(standIn).toContain('Python stopped with Exception. When')
  const syntax = duckNote(errorResult('SyntaxError', 1, 'invalid syntax. Perhaps you forgot a comma?'), 'x = [1 2]', T1, NONE)!.explain
  expect(syntax).toContain('forgot a comma? Look')
})

// Checks a message that already trails off keeps its three dots, and a long message cut just after a period gets three dots, never four.
test('messageDotsStayThree', () => {
  const code = 'def add_bonus(p):\n    raise Exception("x")'
  // Writes the Duck's general line for a custom message on line 2.
  const explain = (message: string) => duckNote(errorResult('Exception', 2, message), code, T1, NONE)!.explain
  expect(explain('Wait...')).toContain('Exception: Wait... When')
  expect(explain('Wait...\nmore')).toContain('Exception: Wait... When')
  const cutAfterPeriod = `${'x'.repeat(119)}.${'y'.repeat(50)}`
  expect(explain(cutAfterPeriod)).toContain(`Exception: ${'x'.repeat(119)}... When`)
  for (const message of ['Wait...', 'Wait...\nmore', cutAfterPeriod, 'Done.', `${'z'.repeat(118)}..${'w'.repeat(9)}`]) {
    expect(explain(message), message).not.toMatch(/\.\.\.\.|[^.]\.\.[^.]/)
  }
})

// Checks AttributeError names a player's own class without guessing a or an from its first letter, so a class called Unit never reads "An Unit".
test('attributeErrorNeedsNoArticleGuess', () => {
  const code = 'def add_bonus(p):\n    return p.hp'
  for (const kind of ['Unit', 'User', 'Hour', 'Item', 'int']) {
    const words = duckNote(errorResult('AttributeError', 2, `'${kind}' object has no attribute 'hp'`), code, T1, NONE)!.explain
    expect(words, kind).toContain(`A value of type ${kind} has nothing called hp`)
    expect(words, kind).not.toMatch(/\bAn? (Unit|User|Hour|Item|int)\b/)
  }
})

// Checks the error lines say only what is true: float() takes 1.5, a KeyError may come from a set, the article fits the type, % counts as dividing, 4 spaces is the usual, and a double-quoted file name is filled in.
test('errorLinesSayOnlyWhatIsTrue', () => {
  const code = 'def add_bonus(p):\n    return p'
  // Writes the Duck's explanation for one error on line 2.
  const explain = (name: string, message: string) => duckNote(errorResult(name, 2, message), code, T1, NONE)!.explain
  expect(explain('ValueError', "could not convert string to float: 'lots'")).toContain('"1.5"')
  expect(explain('KeyError', '3')).toContain('dictionary or set')
  expect(explain('KeyError', '3')).toContain('3')
  for (const quiet of ['', "<a message that can't be shown>"]) {
    const words = explain('KeyError', quiet)
    expect(words, quiet).not.toMatch(/key (it asked for|<)|  |\{key\}/)
    expect(words, quiet).toContain('a key')
  }
  expect(explain('KeyError', "'pop from an empty set'")).toContain('empty')
  expect(explain('AttributeError', "'int' object has no attribute 'upper'")).toContain('A value of type int has nothing called upper')
  expect(explain('AttributeError', "'str' object has no attribute 'upper2'")).toContain('A value of type str has nothing called upper2')
  expect(explain('ZeroDivisionError', 'integer modulo by zero')).toContain('%')
  expect(explain('IndentationError', 'expected an indented block')).toContain('4 more spaces is the usual')
  expect(explain('FileNotFoundError', `[Errno 44] No such file or directory: "it's.txt"`)).toContain(`"it's.txt"`)
})

// Checks a SyntaxError or a NameError defined too late, with no line, points at no place the note doesn't show.
test('noLineWordsPointNowhere', () => {
  const syntax = duckNote(errorResult('SyntaxError', null, "'(' was never closed"), 'x = (1 +', T1, NONE)!.explain
  expect(syntax).not.toMatch(/this part|the spot Python points at/)
  expect(syntax).toContain("'(' was never closed")
  const later = duckNote(errorResult('NameError', null, "name 'total' is not defined"), 'print(total)\ntotal = 3', T1, NONE)!.explain
  expect(later).toContain('total')
  expect(later).not.toMatch(/needed it here|this part/)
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

// Checks a name set only in the body of a one-line else:, elif, try:, except, for, while, with or finally is found, and nothing in the header before the colon is taken for one.
test('definedNames finds a name set only after else:', () => {
  const code = [
    'if ready: first = 1',
    'elif late > 2: second = 2',
    'else: third = 3',
    'try: fourth = 4',
    'except ValueError: fifth = 5',
    'finally: ninth = 9',
    'for i in items[1:]: sixth = 6',
    'while going: seventh = 7',
    'with open(p) as handle: eighth = 8',
    "if pairs == {'a': 1}: tenth = 10",
    'if (n := 3) and f(lambda q: q): eleventh = 11',
    'if size := 4: twelfth = 12',
    'if ready:',
    '    pass',
    'else:',
    '    thirteenth = 13',
  ].join('\n')
  const names = definedNames(code)
  for (const name of ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'i', 'handle', 'n', 'size']) {
    expect(names, name).toContain(name)
  }
  for (const name of ['ValueError', 'ready', 'late', 'items', 'going', 'open', 'p', 'pairs', 'f']) {
    expect(names, name).not.toContain(name)
  }
})

// Checks a NameError offers the closest name even when the code sets that name only after a one-line else:.
test('closestName offers it', () => {
  const code = ['def add_bonus(points):', '    if points: return 0', '    else: total = 3', '    return totl + points'].join('\n')
  expect(closestName('totl', definedNames(code))).toBe('total')
  const note = duckNote(errorResult('NameError', 4, "name 'totl' is not defined"), code, T1, NONE)!
  expect(note.explain).toContain(DUCK_LINES['NameError.closest'].replace('{closest}', 'total'))
})

// Checks a Python message that already ends in three dots or the single ellipsis character gets no period or three dots of the Duck's own after it, in every line whose sentence ends just after the message, on one line or cut from more.
test('a Python message ending in ... gets no extra period or dot', () => {
  const code = 'def add_bonus(p):\n    return p'
  const fourDots = /(\.\.\.|\u2026)[.\u2026]/
  // Writes the Duck's explanation for one error, with or without a line number.
  const explain = (name: string, line: number | null, message: string) => duckNote(errorResult(name, line, message), code, T1, NONE)!.explain
  const ends = Object.entries(DUCK_LINES).filter(([, line]) => /\{(message|error)\}[.\s]/.test(line))
  expect(ends.map(([key]) => key).sort()).toEqual(['IndentationError', 'IndexError', 'SyntaxError', 'SyntaxError.noLine', 'TypeError', 'ValueError', 'general', 'general.noLine'])
  for (const [key] of ends) {
    const error = key.startsWith('general') ? 'Exception' : key.split('.')[0]
    const line = key.endsWith('.noLine') ? null : 2
    for (const tail of ['...', '\u2026']) {
      for (const message of [`Wait${tail}`, `Wait${tail}\nmore`]) {
        const words = explain(error, line, message)
        expect(words, `${key} ${JSON.stringify(message)}`).toContain(`Wait${tail} `)
        expect(words, `${key} ${JSON.stringify(message)}`).not.toMatch(fourDots)
      }
    }
  }
})

// Checks the Duck goes straight to Python's own words for the errors whose free note already says what the error usually means, instead of saying it again.
test.each([
  ['TypeError', 'unsupported operand type(s) for +: \'int\' and \'str\''],
  ['ValueError', 'math domain error'],
  ['IndexError', 'list index out of range'],
])('the Duck opens a %s with Python\'s own words', (name, message) => {
  const note = duckNote(errorResult(name, 2, message), 'def add_bonus(p):\n    return p', T1, NONE)!
  expect(note.explain.startsWith(`Python's own words were: ${message}.`)).toBe(true)
})

// Checks the Duck's lines for a division by zero and a runaway recursion leave out what the free note just said.
test('the Duck does not repeat the free note for ZeroDivisionError or RecursionError', () => {
  expect(DUCK_LINES.ZeroDivisionError).not.toMatch(/refuses/)
  expect(DUCK_LINES.RecursionError).not.toMatch(/kept calling itself|needs a base case/)
})
