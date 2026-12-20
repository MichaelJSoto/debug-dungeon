/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: Tests the background fetch of the game screens: it waits for the browser to be idle, fetches each screen once in the order a run meets them, and keeps going past a screen that fails.
 * Decision: Each test loads a fresh copy of the module, since the module remembers which screens have arrived; the loaders are replaced with fakes so no screen code runs in Node, and the idle wait is handed in so a test decides when the browser is idle.
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type * as Prefetch from '../../src/app/prefetchScreens.ts'

/** The order a run meets the screens, as the design set it. */
const RUN_ORDER = ['map', 'fight', 'report', 'reward', 'typed', 'shop', 'rest', 'betweenFloors', 'runEnd', 'repo']

/** A fresh copy of the module for each test. */
let prefetch: typeof Prefetch

// Loads a fresh copy of the module, so no test sees screens another test fetched.
beforeEach(async () => {
  vi.resetModules()
  prefetch = await import('../../src/app/prefetchScreens.ts')
})

// Puts the real loaders back after each test.
afterEach(() => {
  vi.restoreAllMocks()
})

// Replaces every loader with a fake that records its screen's name in the list it is given, and fails for the names given.
function fakeLoaders(calls: string[], failing: string[] = []): void {
  for (const name of Object.keys(prefetch.SCREEN_LOADERS) as Prefetch.LazyScreen[]) {
    vi.spyOn(prefetch.SCREEN_LOADERS, name).mockImplementation(async () => {
      calls.push(name)
      if (failing.includes(name)) throw new Error(`${name} did not load`)
      return { default: () => null }
    })
  }
}

// Checks nothing is fetched before the idle callback fires, then each screen is fetched once, in the order a run meets them.
test('loadsInRunOrderOnIdle', async () => {
  const calls: string[] = []
  fakeLoaders(calls)
  let idle: (() => void) | undefined
  const done = prefetch.prefetchScreens(undefined, (cb) => {
    idle = cb
  })
  await Promise.resolve()
  expect(calls).toEqual([])
  idle?.()
  await done
  expect(calls).toEqual(RUN_ORDER)
  expect(prefetch.PREFETCH_ORDER).toEqual(RUN_ORDER)
})

// Checks a screen that fails to load doesn't stop the screens after it, and the fetch itself never rejects.
test('aFailedLoaderDoesNotStopTheRest', async () => {
  const calls: string[] = []
  fakeLoaders(calls, ['map', 'report'])
  await expect(prefetch.prefetchScreens(undefined, (cb) => cb())).resolves.toBeUndefined()
  expect(calls).toEqual(RUN_ORDER)
})

// Checks a screen that has arrived is kept for the app, and a second fetch doesn't ask for it again.
test('aScreenThatArrivedIsKeptAndNotFetchedAgain', async () => {
  const calls: string[] = []
  fakeLoaders(calls, ['fight'])
  await prefetch.prefetchScreens(['map', 'fight'], (cb) => cb())
  expect(prefetch.arrivedScreen('map')).toBeDefined()
  expect(prefetch.arrivedScreen('fight')).toBeUndefined()
  await prefetch.prefetchScreens(['map', 'fight'], (cb) => cb())
  expect(calls).toEqual(['map', 'fight', 'fight'])
})

// Checks two fetches of a screen that is still on its way share one load.
test('twoFetchesOfAScreenOnItsWayShareOneLoad', async () => {
  const calls: string[] = []
  fakeLoaders(calls)
  await Promise.all([prefetch.loadScreen('map'), prefetch.loadScreen('map')])
  expect(calls).toEqual(['map'])
})

// Checks the default idle wait uses requestIdleCallback with a 2000 ms timeout where the browser has it, and a 2000 ms timer where it doesn't.
test('whenIdle waits for idle time, or 2 seconds without requestIdleCallback', () => {
  vi.useFakeTimers()
  try {
    const cb = vi.fn()
    prefetch.whenIdle(cb)
    vi.advanceTimersByTime(1999)
    expect(cb).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(cb).toHaveBeenCalledTimes(1)
    const idleCallback = vi.fn((run: () => void, opts: { timeout: number }) => {
      expect(opts).toEqual({ timeout: 2000 })
      run()
      return 1
    })
    vi.stubGlobal('requestIdleCallback', idleCallback)
    const later = vi.fn()
    prefetch.whenIdle(later)
    expect(idleCallback).toHaveBeenCalledTimes(1)
    expect(later).toHaveBeenCalledTimes(1)
  } finally {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})
