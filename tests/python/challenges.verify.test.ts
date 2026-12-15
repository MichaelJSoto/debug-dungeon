/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Proves every Python challenge in real Python: its reference passes and every listed wrong answer fails or errors.
 * Decision: One Pyodide instance is loaded for the whole file and every challenge runs through runChallenge, the same path the game uses, so a weak test set shows up here and is fixed in the challenge data.
 */
import { beforeAll, describe, expect, test } from 'vitest'
import { loadPyodide } from 'pyodide'
import type { PyodideInterface } from 'pyodide'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { runChallenge } from '../../src/runner/harness.ts'

let py: PyodideInterface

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
    expect(result.behavior).toEqual(challenge.behaviorChecks.map((c) => ({ kind: c.kind, passed: true })))
  })

  // Checks that each listed wrong answer is caught, by a failed test or an error.
  test.each(challenge.wrongAnswers.map((w, i) => ({ i, code: w.code })))('wrong answer $i is caught', async ({ code }) => {
    const result = await runChallenge(py, challenge, code)
    expect(['failed', 'error']).toContain(result.status)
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
