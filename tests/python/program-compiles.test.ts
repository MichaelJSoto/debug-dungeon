/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.3
 * Intent: Proves that the program panel's Python text always compiles, for 200 seeded random programs of 1 to 5 cards drawn from every card, each shown as played, as shoved by the Indentation Imp, and with a saved strike() at the top and the lines after a raise greyed; and that every reference card example in The Repo runs as real Python and prints what its comments say.
 * Decision: Each program is wrapped in a one-pass loop after the stubs, as the pre-flight ruling says, so a top-level break is valid, and all 600 compile in a single Python call to keep the suite fast. The stubs give hits and strike, so the floor 2 cards read as they would in a fight. Greying changes no text, but the greyed variant still compiles so the check covers exactly what the panel shows.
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
  'bug = type("B", (), {"hp": 5})(); moth = type("M", (), {"laps": 3})(); x = 5; squash = lambda: None; hits = [1, 2, 3]; strike = lambda: None'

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
    for (const opts of variants) {
      const body = programToPython(cards, opts)
        .split('\n')
        .map((line) => '    ' + line)
        .join('\n')
      sources.push(`${STUBS}\nfor turn in range(1):\n${body}\n`)
    }
  }
  return sources
}

// Checks that every one of the 600 generated programs compiles with no SyntaxError.
test('200 random programs compile, as played, as shoved and with a strike() and a raise', () => {
  const sources = buildSources()
  expect(sources).toHaveLength(600)
  for (const code of ['raise KeyboardInterrupt', 'for h in hits:', 'def strike():', '\n    strike()\n']) {
    expect(sources.some((src) => src.includes(code))).toBe(true)
  }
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
  expect(JSON.parse(failures)).toEqual([])
})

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
