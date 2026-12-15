/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Plays the start of the first day end to end on laptop, tablet and phone sizes: start the tutorial, beat the moth with break and prints, read the bug report, pick a reward card, solve the first typed room in real Python and reach the map, with no console errors and no Content Security Policy problems on the way.
 * Decision: The laptop plays with the keyboard alone (focus and Enter, a key to skip each turn) and the tablet and phone play by tapping, so both ways a player moves through the game are covered on the real game page under the site's own Content Security Policy. After each skipped turn the test waits out the game's short pause, because the new turn shows before the game takes input again and a fast test would lose every press.
 */
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { saveShot } from './support/shots.ts'

/** How long Pyodide may take to boot and run on a CI machine. */
const BOOT_WAIT = { timeout: 60_000 }
/** The most turns the moth fight may take before the test gives up. */
const MAX_TURNS = 12
/** How long to wait after a skipped turn, in milliseconds: a little longer than SKIP_GUARD_MS in FightScreen.tsx, the time the game ignores presses so that the one that skipped does nothing else. */
const AFTER_SKIP = 500

// Presses a control the way this device would: Enter on the keyboard for the laptop, a tap for touch devices.
async function press(page: Page, target: Locator): Promise<void> {
  if (test.info().project.name === 'desktop') {
    await target.focus()
    await page.keyboard.press('Enter')
  } else {
    await target.tap()
  }
}

// Collects console errors, page errors and Content Security Policy messages.
function problems(page: Page): string[] {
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
async function beatTheMoth(page: Page): Promise<void> {
  const report = page.getByRole('heading', { level: 2, name: 'What it did' })
  for (let turn = 1; turn <= MAX_TURNS; turn++) {
    for (const code of ['break', 'print', 'print', 'print', 'squash']) {
      const card = await playable(page, code)
      if (card) await press(page, card)
    }
    await press(page, page.getByRole('button', { name: 'End turn' }))
    if (test.info().project.name === 'desktop') await page.keyboard.press('Escape')
    else await page.locator('.fight').tap({ position: { x: 5, y: 5 } }).catch(() => undefined)
    const next = page.locator('.fight-bug').getByText(`Turn ${turn + 1}`, { exact: true }).or(report)
    await expect(next.first()).toBeVisible({ timeout: 15_000 })
    if (await report.isVisible()) return
    await page.waitForTimeout(AFTER_SKIP)
  }
  throw new Error(`The moth was still standing after ${MAX_TURNS} turns`)
}

// Plays from the title to the map after the first typed room.
test('the first day plays from the title to the map with no errors', async ({ page }) => {
  test.setTimeout(180_000)
  const found = problems(page)
  await page.goto('/')
  await press(page, page.getByRole('button', { name: 'Start your first day' }))
  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await press(page, page.locator('.room[data-state="next"]'))
  await expect(page.locator('.arena canvas')).toHaveCount(1)
  await saveShot(page, 'play-moth')

  await beatTheMoth(page)
  await saveShot(page, 'play-report')
  await press(page, page.getByRole('button', { name: 'Continue' }))

  await expect(page.getByRole('heading', { level: 1, name: 'Pick a card' })).toBeVisible()
  await press(page, page.getByRole('group', { name: 'Cards on offer' }).getByRole('button').first())
  await press(page, page.getByRole('button', { name: 'Add to deck' }))
  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await press(page, page.locator('.room[data-state="next"]'))

  await expect(page.getByRole('heading', { level: 1, name: 'Note from the senior dev' })).toBeVisible()
  const editor = page.getByRole('textbox', { name: 'Your Python' })
  await editor.focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('def add_bonus(text):\n    return int(text) + 3')
  await press(page, page.getByRole('button', { name: 'Run code' }))
  await expect(page.getByRole('list', { name: 'Tests' }).getByText('Passed', { exact: true })).toHaveCount(3, BOOT_WAIT)
  await saveShot(page, 'play-typed-passed')
  await press(page, page.getByRole('button', { name: 'Continue' }))

  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await expect(page.locator('.room[data-state="done"]')).toHaveCount(2)
  expect(found).toEqual([])
})
