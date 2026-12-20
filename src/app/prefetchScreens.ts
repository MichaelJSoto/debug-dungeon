/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: Loads the game screens past the title as parts of their own, and fetches them in the background, in the order a run meets them, once the title has painted and the browser is idle.
 * Decision: Every screen but the title is a lazy part, so the first screen's download only carries the title and what all screens share. The background fetch means a player almost never waits for a screen: by the time they press a room, it has usually arrived, and a screen that has arrived is kept here so the app can show it at once with no stand-in. Screens are fetched one at a time, so the map is never slowed by the shop. Two fetches of a screen on its way share one load, and a failed load is forgotten, so a retry asks the network again; a failure never stops the screens after it, because the screen's own load shows the error when the player reaches it. The loaders sit in one object the tests can replace, and the idle wait is passed in so a test decides when the browser is idle.
 */
import type { ComponentType } from 'react'
import type { ArenaHandle } from '../arena/types.ts'

/** The screens that load later, by the name the game flow gives each screen. */
export type LazyScreen = 'map' | 'fight' | 'typed' | 'report' | 'reward' | 'shop' | 'rest' | 'betweenFloors' | 'runEnd' | 'repo'

/** What every lazy screen is given; only the fight screen uses the arena, the rest ignore it. */
export interface ScreenProps {
  arena: (el: HTMLElement) => Promise<ArenaHandle>
}

/** A lazy screen's module, the way React.lazy wants it. */
export interface ScreenModule {
  default: ComponentType<ScreenProps>
}

/** One loader for each lazy screen; each dynamic import gives Vite a chunk of its own. */
export const SCREEN_LOADERS: Record<LazyScreen, () => Promise<ScreenModule>> = {
  map: () => import('../screens/MapScreen.tsx').then((m) => ({ default: m.MapScreen })),
  fight: () => import('../screens/FightScreen.tsx').then((m) => ({ default: m.FightScreen })),
  typed: () => import('../screens/TypedScreen.tsx').then((m) => ({ default: m.TypedScreen })),
  report: () => import('../screens/ReportScreen.tsx').then((m) => ({ default: m.ReportScreen })),
  reward: () => import('../screens/RewardScreen.tsx').then((m) => ({ default: m.RewardScreen })),
  shop: () => import('../screens/ShopScreen.tsx').then((m) => ({ default: m.ShopScreen })),
  rest: () => import('../screens/RestScreen.tsx').then((m) => ({ default: m.RestScreen })),
  betweenFloors: () => import('../screens/BetweenFloorsScreen.tsx').then((m) => ({ default: m.BetweenFloorsScreen })),
  runEnd: () => import('../screens/RunEndScreen.tsx').then((m) => ({ default: m.RunEndScreen })),
  repo: () => import('../screens/RepoScreen.tsx'),
}

/** The order a run meets the screens: the map, a fight and its report and reward first, then the rest. */
export const PREFETCH_ORDER: readonly LazyScreen[] = ['map', 'fight', 'report', 'reward', 'typed', 'shop', 'rest', 'betweenFloors', 'runEnd', 'repo']

/** How long to wait for idle time before fetching anyway, in ms. */
const IDLE_TIMEOUT_MS = 2000

/** The screens that have arrived, kept so the app can show them at once. */
const arrived: Partial<Record<LazyScreen, ScreenModule>> = {}

/** The loads still on their way, shared by everyone who asks for the same screen. */
const onTheWay: Partial<Record<LazyScreen, Promise<ScreenModule>>> = {}

// Returns a screen's module if it has arrived, or undefined if it hasn't yet.
export function arrivedScreen(name: LazyScreen): ScreenModule | undefined {
  return arrived[name]
}

// Loads one screen: an arrived one at once, one on its way by joining its load, otherwise by asking the network; a failed load is forgotten so the next ask tries again.
export function loadScreen(name: LazyScreen): Promise<ScreenModule> {
  const ready = arrived[name]
  if (ready) return Promise.resolve(ready)
  onTheWay[name] ??= SCREEN_LOADERS[name]().then(
    (module) => {
      arrived[name] = module
      delete onTheWay[name]
      return module
    },
    (error: unknown) => {
      delete onTheWay[name]
      throw error
    },
  )
  return onTheWay[name]
}

// Calls back once the browser is idle, or after 2 seconds where it has no requestIdleCallback (Safari) or stays busy.
export function whenIdle(cb: () => void): void {
  if (typeof globalThis.requestIdleCallback === 'function') globalThis.requestIdleCallback(() => cb(), { timeout: IDLE_TIMEOUT_MS })
  else globalThis.setTimeout(cb, IDLE_TIMEOUT_MS)
}

// Calls back straight away, for a press that means a run is about to start.
export function rightAway(cb: () => void): void {
  cb()
}

// Waits for the idle callback, then fetches each screen in the given order, one at a time, carrying on past any that fail.
export async function prefetchScreens(order: readonly LazyScreen[] = PREFETCH_ORDER, idle: (cb: () => void) => void = whenIdle): Promise<void> {
  await new Promise<void>((resolve) => idle(resolve))
  for (const name of order) {
    try {
      await loadScreen(name)
    } catch {
      // The screen's own load shows the error if the player reaches it.
    }
  }
}
