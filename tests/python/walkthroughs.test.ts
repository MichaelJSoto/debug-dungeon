/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.0
 * Intent: Proves the senior dev's walkthroughs in real Python: every step's code runs, every print prints exactly what its comment says, each part prints exactly its output, and no walkthrough passes any typed round, so none is an answer.
 * Decision: One Pyodide instance is loaded for the whole file, as the other Python tests do. Each step runs as a plain program in a fresh namespace whose print is swapped for one that also notes the line it was called from, so a comment is checked against its own line, not only the output as a whole; a print in a loop or a function that runs several times is joined with ", ", as the reference cards write it. The answer check runs each part's final code as the player's code through runChallenge, the same path the game and the challenge tests use, against every typed challenge, and needs an error or at least one failed value test (a missing function counts, and for a printed-output round the output differs), never only a failed rule. Version 1.0 (stage 6, Task 3): first written with the walkthroughs, so every step and every part is checked in real Python and against every typed round before the panel ever shows it.
 */
import { beforeAll, describe, expect, test } from 'vitest'
import { loadPyodide } from 'pyodide'
import type { PyodideInterface } from 'pyodide'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { runChallenge } from '../../src/runner/harness.ts'
import { WALKTHROUGHS } from '../../src/content/walkthroughs.ts'
import type { Tier } from '../../src/content/reference.ts'

let py: PyodideInterface

/** What one run of a step printed: the whole output, and each printed line with the code line that printed it. */
interface Printed {
  output: string
  lines: [line: number, text: string][]
}

/** Every part of every walkthrough, named for test titles. */
const PARTS = ([1, 2, 3, 4, 5, 6, 7] as Tier[]).flatMap((tier) => WALKTHROUGHS[tier].parts.map((part) => ({ name: `tier ${tier} ${part.idea}`, part })))

// Loads Pyodide once from node_modules before any walkthrough runs.
beforeAll(async () => {
  py = await loadPyodide()
}, 60_000)

// Runs a step's code as a plain program in a fresh namespace and returns what it printed, line by line.
function run(code: string): Printed {
  const result = py.runPython(
    [
      'import io, json, sys',
      'out = io.StringIO()',
      'printed = []',
      'def tracked(*args, sep=" ", end="\\n"):',
      '    text = sep.join(str(a) for a in args)',
      '    printed.append([sys._getframe(1).f_lineno, text])',
      '    out.write(text + end)',
      'exec(compile(code, "<walkthrough>", "exec"), {"print": tracked})',
      'json.dumps({"output": out.getvalue(), "lines": printed})',
    ].join('\n'),
    { globals: py.toPy({ code }) },
  ) as string
  return JSON.parse(result) as Printed
}

// Lists each print line's promise: its line number and the text after "# ", which is what that line prints, joined with ", " when it prints more than once.
function promises(code: string): [line: number, promised: string][] {
  return code.split('\n').flatMap((line, i): [number, string][] => (line.includes('print(') ? [[i + 1, line.slice(line.indexOf('  # ') + 4)]] : []))
}

describe.each(PARTS)('$name', ({ part }) => {
  // Checks every step runs with no error and each print prints exactly what its comment says.
  test.each(part.steps.map((step, i) => ({ n: i + 1, code: step.code })))('step $n runs and prints what its comments say', ({ code }) => {
    const printed = run(code)
    for (const [line, promised] of promises(code)) {
      const said = printed.lines.filter(([at]) => at === line).map(([, text]) => text)
      expect(said.join(', '), `line ${line}`).toBe(promised)
    }
    expect(printed.lines.every(([at]) => promises(code).some(([line]) => line === at))).toBe(true)
  })

  // Checks the final step prints exactly the part's output, line for line.
  test('the final code prints exactly its output', () => {
    const printed = run(part.steps[part.steps.length - 1].code)
    expect(printed.output).toBe(part.output + '\n')
  })
})

describe('no walkthrough is an answer', () => {
  // Checks each part's final code, run as the player's code, fails every typed challenge: an error, or at least one value test that fails.
  test.each(PARTS)('$name fails every typed challenge', async ({ part }) => {
    const code = part.steps[part.steps.length - 1].code
    for (const challenge of Object.values(PYTHON_CHALLENGES)) {
      const result = await runChallenge(py, challenge, code)
      expect(result.status, challenge.id).not.toBe('passed')
      expect(result.status === 'error' || result.tests.some((t) => !t.passed), challenge.id).toBe(true)
    }
  })
})
