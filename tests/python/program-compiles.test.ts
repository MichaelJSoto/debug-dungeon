/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.5
 * Intent: Proves that the program panel's Python text always compiles, for 200 seeded random programs of 1 to 5 cards drawn from every card, each shown as played, as shoved by the Indentation Imp, and with a saved strike() at the top and the lines after a raise greyed; and that every reference card example in The Repo runs as real Python and prints what its comments say.
 * Decision: Each program is wrapped in a one-pass loop after the stubs, as the pre-flight ruling says, so a top-level break is valid, and all 600 compile in a single Python call to keep the suite fast. The stubs give hits and strike, so the floor 2 cards read as they would in a fight. Greying changes no text, but the greyed variant still compiles so the check covers exactly what the panel shows. Version 1.4 (stage 5): the stubs also give fall, hand and a bug with hp, so the floor 3 cards read as they would in a fight, and a second check compiles every order of every card up to three cards long (as played, shoved and saved in a strike()), so no pairing of the new with header and the cards around it can slip past the random draw. No panel line may print fall's result, since fall deals damage and prints nothing. Version 1.5: the every-order check already compiles its 9,516 sources in one Python call, and now carries a 60 s timeout like the Pyodide load, since a slower CI runner went past Vitest's default 5 s.
 */
import { beforeAll, expect, test } from 'vitest'
import { loadPyodide } from 'pyodide'
import type { PyodideInterface } from 'pyodide'
import { CARD_DEFS, makeCard } from '../../src/core/cards.ts'
import type { Card, CardId, Condition } from '../../src/core/cards.ts'
import { programToPython } from '../../src/core/program.ts'
import type { ProgramOptions } from '../../src/core/program.ts'
import { createRng } from '../../src/core/rng.ts'
import { REFERENCE_CARDS } from '../../src/content/reference.ts'

const STUBS =
  'bug = type("B", (), {"hp": 5})(); moth = type("M", (), {"laps": 3})(); x = 5; squash = lambda: None; hits = [1, 2, 3]; strike = lambda: None; hand = [1, 2, 3]\n' +
  'def fall(n):\n    if n == 0: return 0\n    return n + fall(n - 1)'

const CONDITIONS: Condition[] = [
  { subject: 'bug.hp', op: '<', value: 10 },
  { subject: 'moth.laps', op: '>', value: 0 },
  { subject: 'x', op: 'is not None' },
]

let py: PyodideInterface

// Loads Pyodide once from node_modules before the programs compile.
beforeAll(async () => {
  py = await loadPyodide()
}, 60_000)

// Lists the uids of the cards after the first raise, which the panel greys as unreached.
function afterRaise(cards: readonly Card[]): string[] {
  const at = cards.findIndex((c) => c.id === 'raiseInterrupt')
  return at === -1 ? [] : cards.slice(at + 1).map((c) => c.uid)
}

// Builds the 200 seeded programs, each as played, as shoved, and with a saved strike() and greyed lines, as full Python sources: stubs, then the program inside a one-pass loop.
function buildSources(): string[] {
  const rng = createRng('compile')
  const ids = Object.keys(CARD_DEFS) as CardId[]
  // Draws a random card from every card the game has.
  const randomCard = (uid: string) => makeCard(rng.pick(ids), uid, { upgraded: rng.next() < 0.5, condition: rng.pick(CONDITIONS) })
  const sources: string[] = []
  for (let p = 0; p < 200; p++) {
    const count = rng.int(1, 5)
    const cards = Array.from({ length: count }, (_, i) => randomCard(`p${p}c${i}`))
    const strike = Array.from({ length: rng.int(0, 2) }, (_, i) => randomCard(`strike:p${p}s${i}`))
    const variants: ProgramOptions[] = [{ shove: false }, { shove: true }, { strike, unreached: afterRaise(cards) }]
    for (const opts of variants) sources.push(wrap(programToPython(cards, opts)))
  }
  return sources
}

// Checks that every one of the 600 generated programs compiles with no SyntaxError.
test('200 random programs compile, as played, as shoved and with a strike() and a raise', () => {
  const sources = buildSources()
  expect(sources).toHaveLength(600)
  for (const code of ['raise KeyboardInterrupt', 'for h in hits:', 'def strike():', '\n    strike()\n', 'with open("plates") as f:', 'fall(', 'for c in hand']) {
    expect(sources.some((src) => src.includes(code))).toBe(true)
  }
  expect(compileFailures(sources)).toEqual([])
})

// Compiles every source in one Python call and returns each SyntaxError with the source it came from.
function compileFailures(sources: readonly string[]): string[] {
  const failures = py.runPython(
    [
      'import json',
      'failures = []',
      'for src in json.loads(sources_json):',
      '    try:',
      '        compile(src, "<program>", "exec")',
      '    except SyntaxError as e:',
      '        failures.append(f"{e.msg} in:\\n{src}")',
      'json.dumps(failures)',
    ].join('\n'),
    { globals: py.toPy({ sources_json: JSON.stringify(sources) }) },
  ) as string
  return JSON.parse(failures) as string[]
}

// Wraps a program's panel text after the stubs, inside a one-pass loop, as a full Python source.
function wrap(text: string): string {
  const body = text
    .split('\n')
    .map((line) => '    ' + line)
    .join('\n')
  return `${STUBS}\nfor turn in range(1):\n${body}\n`
}

// Lists every row of 1 to maxLength cards drawn from the given ids, in every order, repeats allowed.
function everyOrder(ids: readonly CardId[], maxLength: number): CardId[][] {
  const rows: CardId[][] = []
  let level: CardId[][] = [[]]
  for (let n = 1; n <= maxLength; n++) {
    level = level.flatMap((row) => ids.map((id) => [...row, id]))
    rows.push(...level)
  }
  return rows
}

// Checks every order of every card up to three long compiles as played, as shoved and saved in a strike(), with the floor 3 cards in it, and that no line prints fall.
test('every order of every card up to three long compiles, the floor 3 cards included', () => {
  const ids = Object.keys(CARD_DEFS) as CardId[]
  expect(ids).toEqual(expect.arrayContaining(['withOpen', 'fall', 'sumHand']))
  const sources: string[] = []
  for (const row of everyOrder(ids, 3)) {
    const cards = row.map((id, i) => makeCard(id, `c${i}`))
    const strike = cards.map((c) => ({ ...c, uid: `strike:${c.uid}` }))
    for (const opts of [{}, { shove: true }, { strike: [], unreached: afterRaise(cards) }] as ProgramOptions[]) sources.push(wrap(programToPython(cards, opts)))
    sources.push(wrap(programToPython([makeCard('defStrike', 'd'), ...strike])))
  }
  expect(sources).toHaveLength(4 * (13 + 13 ** 2 + 13 ** 3))
  for (const code of ['with open("plates") as f:', 'bug.hp -= fall(3)', 'bug.hp -= sum([2 for c in hand])']) {
    expect(sources.some((src) => src.includes(code))).toBe(true)
  }
  expect(sources.some((src) => /print\([^)]*fall/.test(src))).toBe(false)
  expect(compileFailures(sources)).toEqual([])
}, 60_000)

// Lists what an example's comments say it prints: the text after "# " on each line that calls print, split on ", " for a print in a loop, one entry per printed line.
function promisedOutput(example: string): string[] {
  return example
    .split('\n')
    .filter((line) => line.trimStart().startsWith('print(') && line.includes('# '))
    .flatMap((line) => line.slice(line.indexOf('# ') + 2).split(', '))
}

// Checks every reference card example compiles and runs in real Python, and prints exactly what its comments promise.
test('every reference card example runs and prints what it says', () => {
  for (const [tier, card] of Object.entries(REFERENCE_CARDS)) {
    const printed = py.runPython(
      [
        'import contextlib, io, json',
        'out = io.StringIO()',
        'with contextlib.redirect_stdout(out):',
        '    exec(compile(example, "<reference>", "exec"), {})',
        'json.dumps(out.getvalue().splitlines())',
      ].join('\n'),
      { globals: py.toPy({ example: card.example }) },
    ) as string
    expect(JSON.parse(printed), `tier ${tier}`).toEqual(promisedOutput(card.example))
  }
})
