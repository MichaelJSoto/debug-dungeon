/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Checks the test-only start helper: a test build opens the screen the address asks for, with any perks it names, and any other build ignores the address.
 * Decision: The production check runs the helper with the production mode string, the same value Vite puts in the game players get, so a player's address can never skip ahead.
 */
import { expect, test } from 'vitest'
import { testStart } from '../../src/app/testStart.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'

// Checks a production build ignores every test parameter.
test('a production build ignores ?seed= and ?room=', () => {
  expect(testStart('?seed=e2e-screens&room=r1b&theme=afterHours', 'production', structuredClone(DEFAULT_SAVE))).toBeUndefined()
})

// Checks a test build with no test parameters leaves the start to the saved game.
test('a test build with no test parameters starts as normal', () => {
  expect(testStart('?utm=x', 'test', structuredClone(DEFAULT_SAVE))).toBeUndefined()
})

// Checks a seed and a room id open that room through the game flow.
test('a test build opens the shop room of a seeded run', () => {
  const state = testStart('?seed=e2e-screens&room=r1b', 'test', structuredClone(DEFAULT_SAVE))!
  expect(state.screen).toBe('shop')
  expect(state.roomId).toBe('r1b')
  expect(state.offers).toHaveLength(3)
})

// Checks the start room of a run and of the tutorial opens its fight.
test('a test build opens the first fight of a run and of the tutorial', () => {
  expect(testStart('?seed=e2e-screens&room=start', 'test', structuredClone(DEFAULT_SAVE))!.screen).toBe('fight')
  expect(testStart('?tutorial&room=tut-t1', 'test', structuredClone(DEFAULT_SAVE))!.screen).toBe('typed')
})

// Checks the look parameters change only the settings of this page.
test('theme, contrast and scale parameters set the page look', () => {
  const state = testStart('?theme=afterHours&contrast=high&scale=1.5', 'test', structuredClone(DEFAULT_SAVE))!
  expect(state.screen).toBe('title')
  expect(state.save.settings).toMatchObject({ theme: 'afterHours', highContrast: true, textScale: 1.5 })
})

// Checks a perks parameter starts the seeded run with those perks, so the browser checks can see the Linter's two moves; unknown names are dropped.
test('a perks parameter starts the seeded run with those perks', () => {
  const state = testStart('?seed=e2e-screens&room=start&perks=linter,bogus', 'test', structuredClone(DEFAULT_SAVE))!
  expect(state.screen).toBe('fight')
  expect(state.run!.perks).toEqual(['linter'])
  expect(testStart('?seed=e2e-screens', 'test', structuredClone(DEFAULT_SAVE))!.run!.perks).toEqual([])
})
