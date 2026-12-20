/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.1
 * Intent: Proves in real Python that the Rubber Duck's checked-in fingerprints still match what every challenge's known wrong answers do, and that a Duck note on a real failed round never shows the challenge's reference code.
 * Decision: The fingerprints are made by scripts/make-fingerprints.ts with the same function this test calls, through runChallenge, the game's own path, so a changed challenge, test or harness that moves a wrong answer's results fails here until the file is made again. A note may quote the player's own line, which can match a reference line (a missing base case keeps the recursive line), so the quote is checked to be exactly the player's line and the reference check reads the Duck's own words: its explanation, the failed test and the known mistake's why line. A reference line that is one bare keyword (break, pass, else:) is everyday English or the name of the idea, so plain words may say it. Version 1.1 (stage 5 fix round 1): each wrong answer whose fingerprint is its own must name exactly its own why line, and one whose fingerprint another wrong answer of the same challenge shares must name none; a different wrong output on the Spider's one-test printed round names none either.
 */
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, test } from 'vitest'
import { loadPyodide } from 'pyodide'
import type { PyodideInterface } from 'pyodide'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { runChallenge } from '../../src/runner/harness.ts'
import { duckNote, fingerprintOf } from '../../src/runner/duck.ts'
import type { DuckNote, Fingerprints } from '../../src/runner/duck.ts'
import { makeFingerprints } from '../../scripts/make-fingerprints.ts'

/** The checked-in fingerprints, read as the file on disk. */
const CHECKED_IN = JSON.parse(readFileSync(new URL('../../src/challenges/python/fingerprints.json', import.meta.url), 'utf8')) as Fingerprints

let py: PyodideInterface

// Loads Pyodide once from node_modules before any round runs.
beforeAll(async () => {
  py = await loadPyodide()
}, 60_000)

// Joins the parts of a note the Duck writes into one text, to search it; the quote is left out, since it must be the player's own line, which the test checks on its own.
function duckWords(note: DuckNote): string {
  const first = note.firstFailure
  return [note.explain, first ? `${first.input}\n${first.got}\n${first.expected}\n${first.who}` : '', note.knownMistake ?? ''].join('\n')
}

// Says whether a reference line is a bare keyword or name (break, pass, else:), which plain words may use without giving any line away.
function bareWord(line: string): boolean {
  return /^[A-Za-z_]\w*:?$/.test(line)
}

// Checks regenerating the fingerprints from real Pyodide gives exactly the checked-in file, so the file can't drift from the challenges.
test('fingerprintsMatchRealPyodide', async () => {
  const fresh = await makeFingerprints(PYTHON_CHALLENGES, (challenge, code) => runChallenge(py, challenge, code))
  expect(fresh).toEqual(CHECKED_IN)
  expect(Object.keys(CHECKED_IN)).toEqual(Object.keys(PYTHON_CHALLENGES))
}, 120_000)

// Says how many of a challenge's checked-in wrong answers share a fingerprint.
function sharing(challengeId: string, results: string): number {
  return (CHECKED_IN[challengeId] ?? []).filter((entry) => entry.results === results).length
}

// Checks a run on the Spider's one-test printed round names its own mistake only: range(1, 5) gets its why line, and other wrong outputs get none.
test('differentWrongOutputOnASingleTestRoundGetsNoKnownMistake', async () => {
  const spider = PYTHON_CHALLENGES['spider-range']
  // Runs a program on the Spider's round and returns the Duck's known mistake for it.
  const mistakeFor = async (code: string) => duckNote(await runChallenge(py, spider, code), code, spider, CHECKED_IN)!.knownMistake
  expect(await mistakeFor('for i in range(1, 5):\n    print(i)')).toBe(spider.wrongAnswers[1].why)
  expect(await mistakeFor('for n in range(1, 5):\n    print(n)  # strands')).toBe(spider.wrongAnswers[1].why)
  expect(await mistakeFor('for i in range(2, 6):\n    print(i)')).toBeUndefined()
  expect(await mistakeFor('for i in range(1, 4):\n    print(i)')).toBeUndefined()
  expect(await mistakeFor('for i in range(5):\n    print(i + 2)')).toBeUndefined()
})

describe.each(Object.values(PYTHON_CHALLENGES))('$id', (challenge) => {
  // Checks every wrong answer's real result gets a note that names its own known mistake when its fingerprint is its own and none when another wrong answer shares it, quotes only the player's own line, and whose own words hold no line of the reference (a bare keyword such as break aside).
  test('neverIncludesReferenceCode', async () => {
    const reference = challenge.reference
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !bareWord(line))
    for (const wrong of challenge.wrongAnswers) {
      const result = await runChallenge(py, challenge, wrong.code)
      const note = duckNote(result, wrong.code, challenge, CHECKED_IN)
      expect(note, wrong.code).not.toBeNull()
      if (sharing(challenge.id, fingerprintOf(result)) === 1) expect(note!.knownMistake, wrong.code).toBe(wrong.why)
      else expect(note!.knownMistake, wrong.code).toBeUndefined()
      if (note!.quote !== undefined) expect(wrong.code.split('\n')[note!.quote.line - 1]).toBe(note!.quote.code)
      const text = duckWords(note!)
      for (const line of reference) expect(text, `${challenge.id}: ${line}`).not.toContain(line)
    }
  })
})
