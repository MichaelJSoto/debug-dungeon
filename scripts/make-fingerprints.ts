/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: Makes the Rubber Duck's fingerprints file: runs every challenge's known wrong answers through real Pyodide and writes what each one's results were, with its why line, to src/challenges/python/fingerprints.json.
 * Decision: makeFingerprints takes the round runner as an argument, so the Python test calls it with the game's own runChallenge and compares the result to the checked-in file, and this script calls it the same way from Node. Node strips the types itself, and one small load hook serves the ?raw Python import that Vite would otherwise provide, so the script runs the shipped harness unchanged; the harness is imported only after the hook is in place. The file keeps the challenges' order and two-space JSON, so a regenerated file differs from the old one only where a result really moved.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import type { Challenge } from '../src/challenges/types.ts'
import { fingerprintOf } from '../src/runner/duck.ts'
import type { Fingerprints } from '../src/runner/duck.ts'
import type { RoundResult } from '../src/runner/types.ts'

/** Where the fingerprints are checked in. */
export const FINGERPRINTS_PATH = fileURLToPath(new URL('../src/challenges/python/fingerprints.json', import.meta.url))

// Runs every challenge's wrong answers, in order, and returns each one's result fingerprint and why line, keyed by challenge id in the challenges' order.
export async function makeFingerprints(
  challenges: Record<string, Challenge>,
  run: (challenge: Challenge, code: string) => Promise<RoundResult>,
): Promise<Fingerprints> {
  const out: Fingerprints = {}
  for (const challenge of Object.values(challenges)) {
    const entries: Fingerprints[string] = []
    for (const wrong of challenge.wrongAnswers) entries.push({ results: fingerprintOf(await run(challenge, wrong.code)), why: wrong.why })
    out[challenge.id] = entries
  }
  return out
}

// Loads Pyodide and the harness, makes the fingerprints and writes them to the checked-in file.
async function main(): Promise<void> {
  registerHooks({
    // Serves a "?raw" import as a module whose default export is the file's text, the way Vite does.
    load(url, context, nextLoad) {
      if (!url.endsWith('?raw')) return nextLoad(url, context)
      const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
      return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
    },
  })
  const { runChallenge } = await import('../src/runner/harness.ts')
  const { PYTHON_CHALLENGES } = await import('../src/challenges/python/index.ts')
  const { loadPyodide } = await import('pyodide')
  const py = await loadPyodide()
  const prints = await makeFingerprints(PYTHON_CHALLENGES, (challenge, code) => runChallenge(py, challenge, code))
  writeFileSync(FINGERPRINTS_PATH, `${JSON.stringify(prints, null, 2)}\n`)
  const count = Object.values(prints).reduce((sum, entries) => sum + entries.length, 0)
  console.log(`Wrote ${count} wrong answer fingerprints for ${Object.keys(prints).length} challenges to ${FINGERPRINTS_PATH}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
