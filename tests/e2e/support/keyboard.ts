/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.1
 * Intent: A stand-in on-screen keyboard for the browser tests: it shrinks the page's visual viewport the way a phone's keyboard does, so a test can check Run code rises with the code keys above it.
 * Decision: No test browser opens a real on-screen keyboard, but the typed screen only learns about one through window.visualViewport (its height and offsetTop against the window's height), so the stand-in replaces that object before the page's scripts run and fires the same resize event a keyboard fires. The layout viewport stays as it is, which is how Safari on an iPhone opens its keyboard and the case where a sticky row would hide behind it. Version 1.1 (stage 5, Task 11 fix): the stand-in carries a __standIn flag, and if the browser refuses to replace window.visualViewport the init script keeps the error instead of stopping; expectStandInKeyboard checks the flag right after the page opens, so a stand-in that never went in fails at once with a message saying so (and the browser's own words, if it refused), not later as a measurement that times out.
 */
import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

/** The window function the stand-in adds: opens a keyboard of this many CSS px, or closes it with 0. */
type OpenKeyboard = (height: number) => void

/** What the stand-in leaves on the window: the opener, and the browser's words if it refused to replace the visual viewport. */
interface StandInWindow {
  __openKeyboard?: OpenKeyboard
  __standInError?: string
}

// Puts the stand-in visual viewport on the page before its scripts run; call it before page.goto.
export async function fakeKeyboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const viewport = new EventTarget()
    let keyboard = 0
    // Builds a read-only property that reads its value when asked.
    const live = (get: () => number): PropertyDescriptor => ({ get, configurable: true, enumerable: true })
    Object.defineProperties(viewport, {
      height: live(() => window.innerHeight - keyboard),
      width: live(() => window.innerWidth),
      offsetTop: live(() => 0),
      offsetLeft: live(() => 0),
      pageTop: live(() => window.scrollY),
      pageLeft: live(() => window.scrollX),
      scale: live(() => 1),
      __standIn: { value: true, enumerable: false },
    })
    try {
      Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => viewport })
    } catch (error) {
      ;(window as unknown as StandInWindow).__standInError = String(error)
    }
    // Opens or closes the stand-in keyboard and tells the page, as a real keyboard's resize does.
    const open: OpenKeyboard = (height) => {
      keyboard = height
      viewport.dispatchEvent(new Event('resize'))
    }
    ;(window as unknown as StandInWindow).__openKeyboard = open
  })
}

// Checks the stand-in visual viewport is the one the page sees, so a browser that refused it fails here with a clear message; call it right after the page opens.
export async function expectStandInKeyboard(page: Page): Promise<void> {
  const state = await page.evaluate(() => {
    const w = window as unknown as StandInWindow
    const flagged = (window.visualViewport as unknown as { __standIn?: boolean } | null)?.__standIn === true
    return { installed: flagged && typeof w.__openKeyboard === 'function', error: w.__standInError ?? null }
  })
  const why = state.error === null ? "window.visualViewport is still the browser's own" : `the browser refused to replace window.visualViewport: ${state.error}`
  expect(state.installed, `The stand-in on-screen keyboard is not installed (${why}); call fakeKeyboard before page.goto`).toBe(true)
}

// Opens the stand-in keyboard high enough that Run code would sit under it, then checks the code keys ride on the keyboard and Run code sits wholly above them, in view, and takes a tap at its center.
export async function expectRunCodeRisesWithKeyboard(page: Page): Promise<void> {
  await expectStandInKeyboard(page)
  const keys = page.getByRole('group', { name: 'Code keys' })
  const run = page.getByRole('button', { name: 'Run code' })
  await expect(keys).toBeVisible()
  await expect(run).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0))
  const inner = await page.evaluate(() => window.innerHeight)
  const before = (await run.boundingBox())!
  const keysHeight = (await keys.boundingBox())!.height
  // The keyboard's top edge lands 40 px above Run code's top, so Run code has to move to stay clear; at least a third of the screen, and never so high Run code can't fit above it.
  const keyboard = Math.min(Math.max(Math.round(inner - keysHeight - before.y + 40), Math.round(inner / 3)), Math.round(inner - keysHeight - before.height - 20))
  expect(before.y + before.height, 'Run code starts low enough for the keyboard to cover it').toBeGreaterThan(inner - keyboard - keysHeight)
  await page.evaluate((height) => (window as unknown as Required<StandInWindow>).__openKeyboard(height), keyboard)
  await expect.poll(async () => Math.round((await keys.boundingBox())!.y + keysHeight)).toBe(inner - keyboard)
  const keysBox = (await keys.boundingBox())!
  await expect.poll(async () => Math.round((await run.boundingBox())!.y + before.height)).toBeLessThanOrEqual(Math.round(keysBox.y) + 1)
  const after = (await run.boundingBox())!
  expect(after.y).toBeGreaterThanOrEqual(0)
  const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.textContent ?? null, [after.x + after.width / 2, after.y + after.height / 2])
  expect(under).toBe('Run code')
  await page.evaluate(() => (window as unknown as Required<StandInWindow>).__openKeyboard(0))
  await expect.poll(async () => Math.round((await keys.boundingBox())!.y + keysHeight)).toBe(inner)
}
