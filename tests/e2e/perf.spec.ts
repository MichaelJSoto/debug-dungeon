/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.4
 * Intent: Checks the game is quick on a mid-range phone: from opening the page to a playable first fight takes under 3 seconds, Python's download waits until that fight is on screen, and Run code pressed again straight after a result still answers in good time now that every run gets a fresh Python.
 * Decision: Runs on the phone project only, in Chromium, where the DevTools protocol can slow the CPU four times and the network to Fast 4G (9 Mbps down, 1.5 Mbps up, 60 ms) with the cache off. Each button is pressed as soon as it can be, so the time measures the game and not a slow test. The time is read from the page's own clock, which starts at navigation, and kept as a test note for the build log. Version 1.2 (stage 6, Task 9): every run of code now gets a fresh Python, so a press soon after a result can wait for one to boot. On the first senior dev note, a wrong answer is run three times, each press made as soon as Run code takes one; the second and third presses are timed in the page from the press to the moment Running your code... goes, so the time holds any wait for a fresh Python and the run itself but not the tests ticking in. The third press is the one most likely to wait, since the spare that takes it began booting only when the first run was answered. The cache stays on for this check, as it is for a player whose browser already fetched Python, so each new worker is timed booting, not downloading. Both times are printed for the build notes, and the ceiling is set loosely for the first CI run, to be tightened from that number. Version 1.3 (stage 6, Task 13): the ceiling is tightened to 10 seconds from two CI runs, where the slowest press on the throttled phone answered after 5.3 seconds. Version 1.4 (stage 7): the booting note's new words.
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { press, selectAllCode } from './support/play.ts'

/** How long the first fight may take to become playable, in ms from navigation. */
const FIRST_FIGHT_MS = 3000

/**
 * How long a run of code may take from the press to its answer when it may wait for a fresh Python to boot. Two CI runs on
 * this throttled profile answered the slowest press after 2.0 and 5.3 seconds, so 10 seconds leaves room for a slow machine
 * while still catching a boot that has gone wrong.
 */
const FRESH_RUN_MS = 10_000

/** An answer to the first senior dev note that stops with a TypeError, so every press is a full run that costs 3 HP. */
const WRONG_ANSWER = 'def add_bonus(text):\n    return text + 3'

/** What the typed screen says beside Run code while a run is on its way. */
const RUNNING = 'Running your code...'

/** Fast 4G in bytes per second, as the design set it. */
const DOWN = (9 * 1024 * 1024) / 8
const UP = (1.5 * 1024 * 1024) / 8

// Runs these checks only on the Chromium phone project.
test.beforeEach(({ browserName }, info) => {
  test.skip(info.project.name !== 'phone' || browserName !== 'chromium', 'Throttling needs Chromium, and the budget is for a phone')
})

// Slows this page's CPU and network to the phone profile and turns the cache off, unless keepCache is set.
async function throttle(page: Page, keepCache = false): Promise<void> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: !keepCache })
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

// Starts noting, on the page's own clock, each press of Run code and each moment its run's answer arrives (Running your code... goes away).
function recordRuns(running: string): void {
  const times = { pressed: [] as number[], answered: [] as number[] }
  Object.assign(window, { runTimes: times })
  let wasRunning = false
  document.addEventListener(
    'click',
    (event) => {
      const button = event.target instanceof Element ? event.target.closest('button') : null
      if (button?.textContent?.trim() === 'Run code') times.pressed.push(performance.now())
    },
    true,
  )
  new MutationObserver(() => {
    const now = [...document.querySelectorAll('.run-row .meta')].some((el) => el.textContent === running)
    if (wasRunning && !now) times.answered.push(performance.now())
    wasRunning = now
  }).observe(document.body, { childList: true, subtree: true, characterData: true })
}

// Checks that Run code pressed again as soon as it can be, twice after a first press, answers within FRESH_RUN_MS each time though every run needs a Python that has never run code, and prints both times for the build notes.
test('quick Run code presses each get a fresh Python in time on a throttled phone', async ({ page }) => {
  test.setTimeout(240_000)
  await throttle(page, true)
  await page.goto('/tests/e2e/typed.html')
  await expect(page.getByText('HP 40 of 40', { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('.cm-content')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('Starting Python...', { exact: true })).toHaveCount(0, { timeout: 180_000 })
  await page.locator('.cm-content').click()
  await selectAllCode(page)
  await page.keyboard.insertText(WRONG_ANSWER)
  await page.evaluate(recordRuns, RUNNING)
  const run = page.getByRole('button', { name: 'Run code' })
  for (const hp of [37, 34, 31]) {
    await press(page, run)
    await expect(page.getByText(`HP ${hp} of 40`, { exact: true })).toBeVisible({ timeout: 60_000 })
  }
  const times = await page.evaluate(() => (window as unknown as { runTimes: { pressed: number[]; answered: number[] } }).runTimes)
  expect(times.pressed).toHaveLength(3)
  expect(times.answered).toHaveLength(3)
  const [second, third] = [1, 2].map((i) => Math.round(times.answered[i] - times.pressed[i]))
  test.info().annotations.push({ type: 'second press to answer ms', description: String(second) }, { type: 'third press to answer ms', description: String(third) })
  console.log(`Fresh Python on the throttled phone: second press answered after ${second} ms, third after ${third} ms.`)
  expect(second).toBeLessThan(FRESH_RUN_MS)
  expect(third).toBeLessThan(FRESH_RUN_MS)
})
