/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.6
 * Intent: Moves a browser test makes the way a player does: pressing a control by keyboard or tap, collecting console problems, beating the first day's card fights (the moth and the beetle), hiding Python from the page to play as a browser that can't run it, and checking Run code sits clear of the code keys row on a touch screen.
 * Decision: Shared by the first-day play test and the Continue run test so both play the fight the same way. Laptop projects (Chrome and Firefox) press with the keyboard and touch projects tap, read from the device's touch setting so a new browser project needs no change here. After each skipped turn the test waits out the game's short pause, because the new turn shows before the game takes input again and a fast test would lose every press. Select all uses the key the focused box expects: the plain text box follows the test machine, CodeMirror follows the device it thinks it is on, so an iPhone gets Meta even on a Linux runner. Hiding Python takes WebAssembly off the page before any script runs, which is one of the three things the game checks, and turns away any request for Pyodide, so the test also proves nothing tries to download it. The Run code check measures in one step in the page, so the boxes and the hit tests all describe the same moment, and it asks the page what is under Run code's center and just above its bottom edge, since a tap goes to whatever is on top there, not to the button a locator names. Version 1.5 (stage 6): the README demo recorder finds its cards with playable too, so the two never disagree about how a card is written on the page. Version 1.6 (stage 6): selecting all the code picks its key by which box has focus, and the full editor could arrive between that look and the press, so an emulated iPhone sent it the Windows key and the new code landed in front of the starter code. It now looks again after the press and presses once more if the editor came in.
 */
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

// Says whether focus is in the full code editor, and whether that editor takes this device for an Apple one.
async function focusedEditor(page: Page): Promise<{ full: boolean; apple: boolean }> {
  return page.evaluate(() => ({
    full: document.activeElement?.closest('.cm-content') != null,
    apple: /Mac/.test(navigator.platform) || /Mobile\/\w+/.test(navigator.userAgent),
  }))
}

// Selects all the code in the focused box: Meta+A in CodeMirror on an Apple device (an emulated iPhone included), as CodeMirror reads the device; the machine's own key everywhere else. Presses again if the full editor took the plain box's place meanwhile; once selected, the game itself keeps the selection through that change.
export async function selectAllCode(page: Page): Promise<void> {
  const before = await focusedEditor(page)
  await page.keyboard.press(before.full && before.apple ? 'Meta+a' : 'ControlOrMeta+a')
  if (!before.full && (await focusedEditor(page)).full) await selectAllCode(page)
}

/** How long Pyodide may take to boot and run on a CI machine. */
export const BOOT_WAIT = { timeout: 60_000 }
/** The most turns a first day card fight may take before the test gives up. */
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
export async function playable(page: Page, code: string): Promise<Locator | null> {
  const cards = page.getByRole('group', { name: 'Your hand' }).locator(`button[data-playable="true"]`)
  for (const card of await cards.all()) {
    if (((await card.locator('.card-code').textContent()) ?? '').startsWith(code)) return card
  }
  return null
}

// Makes the page a browser that can't run Python: no WebAssembly from the first script on, and every Pyodide request turned away.
export async function hidePython(page: Page): Promise<void> {
  await page.addInitScript(() => {
    delete (globalThis as { WebAssembly?: unknown }).WebAssembly
  })
  await page.route('**/pyodide/**', (route) => route.abort())
}

// Plays the moth fight turn by turn: break first, then prints and squash, then End turn, skipping each turn's playback.
export async function beatTheMoth(page: Page): Promise<void> {
  await beatCardFight(page, 'moth')
}

// Plays a first day card fight turn by turn the way the moth is beaten (flow.test.ts checks the same moves beat the beetle too), and names the bug if it is still standing.
export async function beatCardFight(page: Page, bug: string): Promise<void> {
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
  throw new Error(`The ${bug} was still standing after ${MAX_TURNS} turns`)
}

// Checks Run code sits wholly above the code keys row: the row starts at or below Run code's bottom, and the page finds Run code on top at its center and 2 px above its bottom edge, where a finger lands.
export async function expectRunCodeClear(page: Page): Promise<void> {
  const seen = await page.getByRole('button', { name: 'Run code' }).evaluate((run) => {
    const box = run.getBoundingClientRect()
    const keys = document.querySelector('.code-keys')!.getBoundingClientRect()
    const x = box.left + box.width / 2
    // Says whether Run code (or its own text) is what a tap at this height on its middle would hit.
    const onTop = (y: number) => {
      const hit = document.elementFromPoint(x, y)
      return hit !== null && run.contains(hit)
    }
    return { gap: keys.top - box.bottom, center: onTop(box.top + box.height / 2), bottomEdge: onTop(box.bottom - 2) }
  })
  expect(seen.gap, `Run code overlaps the code keys row by ${-seen.gap} px`).toBeGreaterThanOrEqual(0)
  expect(seen).toMatchObject({ center: true, bottomEdge: true })
}
