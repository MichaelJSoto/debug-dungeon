/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: Moves a browser test makes the way a player does: pressing a control by keyboard or tap, collecting console problems, and beating the first-day moth fight.
 * Decision: Shared by the first-day play test and the Continue run test so both play the fight the same way. Laptop projects (Chrome and Firefox) press with the keyboard and touch projects tap, read from the device's touch setting so a new browser project needs no change here. After each skipped turn the test waits out the game's short pause, because the new turn shows before the game takes input again and a fast test would lose every press. Select all uses the key the focused box expects: the plain text box follows the test machine, CodeMirror follows the device it thinks it is on, so an iPhone gets Meta even on a Linux runner.
 */
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

// Selects all the code in the focused box: Meta+A in CodeMirror on an Apple device (an emulated iPhone included), as CodeMirror reads the device; the machine's own key everywhere else.
export async function selectAllCode(page: Page): Promise<void> {
  const appleEditor = await page.evaluate(() => {
    const inEditor = document.activeElement?.closest('.cm-content') != null
    const apple = /Mac/.test(navigator.platform) || /Mobile\/\w+/.test(navigator.userAgent)
    return inEditor && apple
  })
  await page.keyboard.press(appleEditor ? 'Meta+a' : 'ControlOrMeta+a')
}

/** How long Pyodide may take to boot and run on a CI machine. */
export const BOOT_WAIT = { timeout: 60_000 }
/** The most turns the moth fight may take before the test gives up. */
const MAX_TURNS = 12
/** How long to wait after a skipped turn, in milliseconds: a little longer than SKIP_GUARD_MS in FightScreen.tsx, the time the game ignores presses so that the one that skipped does nothing else. */
const AFTER_SKIP = 500

/** Whether this project's device is a touch device (phones and tablets) rather than a laptop with a keyboard. */
function touch(): boolean {
  return test.info().project.use.hasTouch === true
}

// Presses a control the way this device would: Enter on the keyboard for a laptop, a tap for touch devices.
export async function press(page: Page, target: Locator): Promise<void> {
  if (!touch()) {
    await target.focus()
    await page.keyboard.press('Enter')
  } else {
    await target.tap()
  }
}

// Collects console errors, page errors and Content Security Policy messages.
export function problems(page: Page): string[] {
  const found: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.text().includes('Content Security Policy')) found.push(msg.text())
  })
  page.on('pageerror', (err) => found.push(err.message))
  return found
}

// Returns the first playable card in the hand whose code starts with the given text, if there is one.
async function playable(page: Page, code: string): Promise<Locator | null> {
  const cards = page.getByRole('group', { name: 'Your hand' }).locator(`button[data-playable="true"]`)
  for (const card of await cards.all()) {
    if (((await card.locator('.card-code').textContent()) ?? '').startsWith(code)) return card
  }
  return null
}

// Plays the moth fight turn by turn: break first, then prints and squash, then End turn, skipping each turn's playback.
export async function beatTheMoth(page: Page): Promise<void> {
  const report = page.getByRole('heading', { level: 2, name: 'What it did' })
  for (let turn = 1; turn <= MAX_TURNS; turn++) {
    for (const code of ['break', 'print', 'print', 'print', 'squash']) {
      const card = await playable(page, code)
      if (card) await press(page, card)
    }
    await press(page, page.getByRole('button', { name: 'End turn' }))
    if (!touch()) await page.keyboard.press('Escape')
    else await page.locator('.fight').tap({ position: { x: 5, y: 5 } }).catch(() => undefined)
    const next = page.locator('.fight-bug').getByText(`Turn ${turn + 1}`, { exact: true }).or(report)
    await expect(next.first()).toBeVisible({ timeout: 15_000 })
    if (await report.isVisible()) return
    await page.waitForTimeout(AFTER_SKIP)
  }
  throw new Error(`The moth was still standing after ${MAX_TURNS} turns`)
}
