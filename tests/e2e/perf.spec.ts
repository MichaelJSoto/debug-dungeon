/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Checks the game is quick on a mid-range phone: from opening the page to a playable first fight takes under 3 seconds, and Python's download waits until that fight is on screen.
 * Decision: Runs on the phone project only, in Chromium, where the DevTools protocol can slow the CPU four times and the network to Fast 4G (9 Mbps down, 1.5 Mbps up, 60 ms) with the cache off. Each button is pressed as soon as it can be, so the time measures the game and not a slow test. The time is read from the page's own clock, which starts at navigation, and kept as a test note for the build log.
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { press } from './support/play.ts'

/** How long the first fight may take to become playable, in ms from navigation. */
const FIRST_FIGHT_MS = 3000

/** Fast 4G in bytes per second, as the design set it. */
const DOWN = (9 * 1024 * 1024) / 8
const UP = (1.5 * 1024 * 1024) / 8

// Runs these checks only on the Chromium phone project.
test.beforeEach(({ browserName }, info) => {
  test.skip(info.project.name !== 'phone' || browserName !== 'chromium', 'Throttling needs Chromium, and the budget is for a phone')
})

// Slows this page's CPU and network to the phone profile and turns the cache off.
async function throttle(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: DOWN, uploadThroughput: UP })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
}

// Plays from the title into the first fight as fast as a player could, and returns the page's time when End turn is ready.
async function toFirstFight(page: Page): Promise<number> {
  await page.goto('/')
  await press(page, page.getByRole('button', { name: 'Start your first day' }))
  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  const gotIt = page.getByRole('button', { name: 'Got it' })
  if (await gotIt.isVisible()) await press(page, gotIt)
  await press(page, page.locator('.room[data-state="next"]'))
  const endTurn = page.getByRole('button', { name: 'End turn' })
  await expect(endTurn).toBeVisible({ timeout: 20_000 })
  await expect(endTurn).toBeEnabled()
  return page.evaluate(() => performance.now())
}

// Checks the first fight is playable within 3 seconds of navigation on the throttled phone.
test('the first fight is playable within 3 seconds on a throttled phone', async ({ page }) => {
  test.setTimeout(60_000)
  await throttle(page)
  const ms = Math.round(await toFirstFight(page))
  test.info().annotations.push({ type: 'first fight ms', description: String(ms) })
  console.log(`First fight playable after ${ms} ms on the throttled phone.`)
  expect(ms).toBeLessThan(FIRST_FIGHT_MS)
})

// Checks no Python file is asked for before the first fight is on screen.
test('Python waits until the first fight is on screen', async ({ page }) => {
  test.setTimeout(60_000)
  await throttle(page)
  const pyodide: number[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.includes('/pyodide/')) pyodide.push(Date.now())
  })
  await toFirstFight(page)
  const shownAt = Date.now()
  const early = pyodide.filter((at) => at < shownAt)
  test.info().annotations.push({ type: 'pyodide requests before the fight', description: String(early.length) })
  expect(early).toEqual([])
})
