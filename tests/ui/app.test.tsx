/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: Smoke test that the screen test setup can render the app, and checks a game screen that loads later: its stand-in while it loads, and a retry when it fails to.
 * Decision: Kept as the first screen test so a broken jsdom or JSX setup fails here with one clear message before any screen test runs. Version 1.1: the lazy screen tests load a fresh copy of the app, since the test setup fetches every screen up front and the app remembers screens that have arrived; the map's loader is then held or made to fail once, the way a slow or broken network would. Version 1.2: a screen whose code breaks while it shows is not a failed load, so it gets the plain note with a way back to the title, where Continue run picks the run up, and no Try again.
 */
import { render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../src/App.tsx'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { RUN_LOG_KEY } from '../../src/game/runLog.ts'
import { memoryStorage } from './support/memoryStorage.ts'

// Checks the app renders its title as the page's main heading.
test('app renders a level 1 heading named Debug Dungeon', () => {
  render(<App />)
  expect(screen.getByRole('heading', { level: 1, name: 'Debug Dungeon' })).toBeInTheDocument()
})

// Puts the real loaders back after each test.
afterEach(() => {
  vi.restoreAllMocks()
})

// Loads a fresh copy of the app and its screen loaders, with no screen fetched yet.
async function freshApp() {
  vi.resetModules()
  const { default: FreshApp } = await import('../../src/App.tsx')
  const prefetch = await import('../../src/app/prefetchScreens.ts')
  const standIn = await import('../../src/screens/ScreenStandIn.tsx')
  return { FreshApp, prefetch, standIn }
}

// Stands in for the Phaser arena.
const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })

// Checks that with the map still on its way, starting the first day shows the stand-in, keeps the run, and shows the map once it arrives.
test('showsStandInWhileMapLoads', async () => {
  const { FreshApp, prefetch, standIn } = await freshApp()
  let arrive: (module: unknown) => void = () => undefined
  const held = new Promise((resolve) => {
    arrive = resolve
  })
  const map = vi.spyOn(prefetch.SCREEN_LOADERS, 'map').mockReturnValue(held as ReturnType<typeof prefetch.SCREEN_LOADERS.map>)
  const storage = memoryStorage()
  const user = userEvent.setup()
  render(<FreshApp storage={storage} arena={arena} editor="plain" fetcher={async () => new Response('', { status: 404 })} />)
  await user.click(screen.getByRole('button', { name: 'Start your first day' }))
  expect(screen.getByText(standIn.SCREEN_LOADING_LINE)).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1, name: standIn.STAND_IN_HEADINGS.map })).toHaveFocus()
  expect(screen.queryByRole('heading', { name: 'The floor map' })).toBeNull()
  expect(storage.getItem(RUN_LOG_KEY)).not.toBeNull()
  arrive(await import('../../src/screens/MapScreen.tsx').then((m) => ({ default: m.MapScreen })))
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toHaveFocus()
  expect(screen.queryByText(standIn.SCREEN_LOADING_LINE)).toBeNull()
  expect(map).toHaveBeenCalledTimes(1)
})

// Checks a map that fails to load shows the failed note with focus on its heading, asks whether a newer version is online, and Try again loads it with the run untouched.
test('retriesAFailedScreenLoad', async () => {
  const { FreshApp, prefetch, standIn } = await freshApp()
  const map = vi.spyOn(prefetch.SCREEN_LOADERS, 'map').mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
  const fetcher = vi.fn(async () => new Response('', { status: 404 }))
  const storage = memoryStorage()
  const user = userEvent.setup()
  render(<FreshApp storage={storage} arena={arena} editor="plain" fetcher={fetcher} />)
  await user.click(screen.getByRole('button', { name: 'Start your first day' }))
  expect(await screen.findByText(standIn.SCREEN_FAILED_NOTE)).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1, name: standIn.STAND_IN_HEADINGS.map })).toHaveFocus()
  expect(fetcher).toHaveBeenCalled()
  const log = storage.getItem(RUN_LOG_KEY)
  expect(log).not.toBeNull()
  const retry = screen.getByRole('button', { name: standIn.TRY_AGAIN })
  expect(retry).toHaveAttribute('data-variant', 'accent')
  await user.click(retry)
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toHaveFocus()
  expect(screen.queryByText(standIn.SCREEN_FAILED_NOTE)).toBeNull()
  expect(storage.getItem(RUN_LOG_KEY)).toBe(log)
  expect(map.mock.calls.length).toBeGreaterThanOrEqual(2)
})

// Checks a map whose code breaks while it shows gets the plain note with focus on its heading, no Try again, and Back to the title, where Continue run picks the run up.
test('aScreenThatBreaksGetsAWayBackToTheTitle', async () => {
  const { FreshApp, prefetch, standIn } = await freshApp()
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  // A map screen whose code breaks as soon as it renders.
  function BrokenMap(): never {
    throw new TypeError("Cannot read properties of undefined (reading 'rooms')")
  }
  vi.spyOn(prefetch.SCREEN_LOADERS, 'map').mockResolvedValue({ default: BrokenMap })
  const storage = memoryStorage()
  const user = userEvent.setup()
  render(<FreshApp storage={storage} arena={arena} editor="plain" fetcher={async () => new Response('', { status: 404 })} />)
  await user.click(screen.getByRole('button', { name: 'Start your first day' }))
  expect(await screen.findByText(standIn.SCREEN_CRASHED_NOTE)).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1, name: standIn.STAND_IN_HEADINGS.map })).toHaveFocus()
  expect(screen.queryByRole('button', { name: standIn.TRY_AGAIN })).toBeNull()
  expect(screen.queryByText(standIn.SCREEN_FAILED_NOTE)).toBeNull()
  expect(log.mock.calls.filter((call) => call[0] === 'A part of the game broke while it was showing:')).toHaveLength(1)
  const back = screen.getByRole('button', { name: standIn.BACK_TO_TITLE })
  expect(back).toHaveAttribute('data-variant', 'accent')
  await user.click(back)
  expect(await screen.findByRole('button', { name: 'Continue run' })).toBeInTheDocument()
  expect(storage.getItem(RUN_LOG_KEY)).not.toBeNull()
})
