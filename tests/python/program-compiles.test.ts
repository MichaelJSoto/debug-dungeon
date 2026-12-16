/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.1
 * Intent: Proves that the program panel's Python text always compiles, for 200 seeded random programs of 1 to 5 cards, each shown as played and as shoved by the Indentation Imp.
 * Decision: Each program is wrapped in a one-pass loop after the stubs, as the pre-flight ruling says, so a top-level break is valid, and all 400 compile in a single Python call to keep the suite fast.
 */
import { beforeAll, expect, test } from 'vitest'
import { loadPyodide } from 'pyodide'
import type { PyodideInterface } from 'pyodide'
import { CARD_DEFS, makeCard } from '../../src/core/cards.ts'
import type { CardId, Condition } from '../../src/core/cards.ts'
import { programToPython } from '../../src/core/program.ts'
import { createRng } from '../../src/core/rng.ts'

const STUBS = 'bug = type("B", (), {"hp": 5})(); moth = type("M", (), {"laps": 3})(); x = 5; squash = lambda: None'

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

// Builds the 200 seeded programs, each as played and as shoved, as full Python sources: stubs, then the program inside a one-pass loop.
function buildSources(): string[] {
  const rng = createRng('compile')
  const ids = Object.keys(CARD_DEFS) as CardId[]
  const sources: string[] = []
  for (let p = 0; p < 200; p++) {
    const count = rng.int(1, 5)
    const cards = Array.from({ length: count }, (_, i) =>
      makeCard(rng.pick(ids), `p${p}c${i}`, { upgraded: rng.next() < 0.5, condition: rng.pick(CONDITIONS) }),
    )
    for (const shove of [false, true]) {
      const body = programToPython(cards, { shove })
        .split('\n')
        .map((line) => '    ' + line)
        .join('\n')
      sources.push(`${STUBS}\nfor turn in range(1):\n${body}\n`)
    }
  }
  return sources
}

// Checks that every one of the 400 generated programs compiles with no SyntaxError.
test('200 random programs compile, as played and as shoved', () => {
  const sources = buildSources()
  expect(sources).toHaveLength(400)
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
