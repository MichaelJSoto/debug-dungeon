/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.5
 * Intent: Checks the test-only start helper: a test build opens the screen the address asks for, with any perks it names and on floor 2 or floor 3 when it asks, and any other build ignores the address.
 * Decision: The production check runs the helper with the production mode string, the same value Vite puts in the game players get, so a player's address can never skip ahead. Version 1.3 (stage 5, Task 8): ?floor=3 takes the seeded run down the stairs twice, so the browser checks can open floor 3's map and the Memory Leak; any other value still leaves the run on floor 1. Version 1.4 (stage 6, Task 1): a test build starts its seeded run and its first day with the rules marker, so the first day's full hint is free and the seeded Student run's costs 10. Version 1.5 (stage 6, Task 5): ?difficulty=beginner starts the seeded run on Beginner, so the browser checks can open a typed round with its walkthrough; any other value leaves it on Student.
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

// Checks a floor parameter of 2 takes the seeded run down the stairs the way the game does, so the browser checks can open floor 2's map, its typed elites and the Hydra without playing floor 1.
test('a floor parameter of 2 opens floor 2 of the seeded run', () => {
  const map = testStart('?seed=e2e-screens&floor=2', 'test', structuredClone(DEFAULT_SAVE))!
  expect(map.screen).toBe('map')
  expect(map.run!.floor).toBe(2)
  expect(map.floor!.bossId).toBe('f2-boss')
  const boss = testStart('?seed=e2e-screens&floor=2&room=f2-boss', 'test', structuredClone(DEFAULT_SAVE))!
  expect(boss.screen).toBe('typed')
  expect(boss.floor!.rooms.find((room) => room.id === 'f2-boss')!.bugId).toBe('spaghettiHydra')
  const elite = map.floor!.rooms.find((room) => room.kind === 'elite')!
  expect(testStart(`?seed=e2e-screens&floor=2&room=${elite.id}`, 'test', structuredClone(DEFAULT_SAVE))!.screen).toBe('typed')
})

// Checks a floor parameter of 3 takes the seeded run down the stairs twice, so the browser checks can open floor 3's map and the Memory Leak without playing two floors.
test('a floor parameter of 3 opens floor 3 of the seeded run', () => {
  const map = testStart('?seed=e2e-screens&floor=3', 'test', structuredClone(DEFAULT_SAVE))!
  expect(map.screen).toBe('map')
  expect(map.run!.floor).toBe(3)
  expect(map.floor!.bossId).toBe('f3-boss')
  const boss = testStart('?seed=e2e-screens&floor=3&room=f3-boss', 'test', structuredClone(DEFAULT_SAVE))!
  expect(boss.screen).toBe('typed')
  expect(boss.typed!.speaker).toBe('memoryLeak')
})

// Checks any other floor value leaves the run on floor 1.
test('a floor parameter other than 2 or 3 leaves the run on floor 1', () => {
  expect(testStart('?seed=e2e-screens&floor=4', 'test', structuredClone(DEFAULT_SAVE))!.run!.floor).toBe(1)
  expect(testStart('?seed=e2e-screens&floor=1', 'test', structuredClone(DEFAULT_SAVE))!.run!.floor).toBe(1)
})

// Checks a test build starts its seeded run and its first day with today's rules marker, as the title does, so a browser check sees the full hint at today's price.
test('a test build starts runs with the rules marker', () => {
  expect(testStart('?seed=e2e-screens', 'test', structuredClone(DEFAULT_SAVE))!.run!.fullHintCost).toBe(10)
  expect(testStart('?tutorial', 'test', structuredClone(DEFAULT_SAVE))!.run!.fullHintCost).toBe(0)
})

// Checks a difficulty parameter of beginner starts the seeded run on Beginner, with its free full hint, so the browser checks can open the Hydra with its walkthrough; any other value keeps Student.
test('a difficulty parameter of beginner starts the seeded run on Beginner', () => {
  const hydra = testStart('?seed=e2e-screens&floor=2&room=f2-boss&difficulty=beginner', 'test', structuredClone(DEFAULT_SAVE))!
  expect(hydra.screen).toBe('typed')
  expect(hydra.run!.difficulty).toBe('beginner')
  expect(hydra.run!.fullHintCost).toBe(0)
  expect(testStart('?seed=e2e-screens&difficulty=expert', 'test', structuredClone(DEFAULT_SAVE))!.run!.difficulty).toBe('student')
})
