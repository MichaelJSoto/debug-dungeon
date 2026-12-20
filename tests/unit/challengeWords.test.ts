/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: Tests the lazy loader for the full typed challenges that the Python runner uses: one shared load, a plain refusal for an unknown id, and a failed load that is forgotten so the next ask tries again.
 * Decision: Each test loads a fresh copy of the loader, since it remembers its load; a failed download is made by mocking the challenges module to throw once, the way a dropped network would.
 */
import { afterEach, expect, test, vi } from 'vitest'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'

// Puts the real challenges module back after each test.
afterEach(() => {
  vi.doUnmock('../../src/challenges/python/index.ts')
  vi.resetModules()
})

// Loads a fresh copy of the loader, with nothing loaded yet.
async function freshWords() {
  vi.resetModules()
  return import('../../src/challenges/words.ts')
}

// Checks every ask shares one load and gets the same challenges the game defines.
test('loadChallenges shares one load of every challenge', async () => {
  const words = await freshWords()
  const first = words.loadChallenges()
  expect(words.loadChallenges()).toBe(first)
  expect(Object.keys(await first).sort()).toEqual(Object.keys(PYTHON_CHALLENGES).sort())
  expect((await words.loadChallenge('hydra-2')).prompt).toBe(PYTHON_CHALLENGES['hydra-2'].prompt)
})

// Checks an id no challenge has is refused with a plain message.
test('loadChallenge refuses an unknown id', async () => {
  const words = await freshWords()
  await expect(words.loadChallenge('no-such-round')).rejects.toThrow('No Python challenge with id no-such-round.')
})

// Checks a failed load is forgotten, so the next ask loads again and succeeds.
test('a failed load is forgotten so a retry asks again', async () => {
  vi.resetModules()
  vi.doMock('../../src/challenges/python/index.ts', () => {
    throw new TypeError('Failed to fetch dynamically imported module')
  })
  const words = await import('../../src/challenges/words.ts')
  await expect(words.loadChallenges()).rejects.toThrow()
  vi.doUnmock('../../src/challenges/python/index.ts')
  vi.resetModules()
  expect(Object.keys(await words.loadChallenges())).toContain('bomb-1')
})
