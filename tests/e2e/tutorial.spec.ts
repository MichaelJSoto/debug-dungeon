/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the senior dev's tutorial notes in a real browser on laptop, tablet and phone sizes: on the first map, in the moth fight and in the first typed room, each note fits with no sideways scroll, never overlaps the hand or Run code, passes an axe check in both themes, and a screenshot is kept of each.
 * Decision: The map, fight and typed test pages already open the tutorial, so this uses them as they are; overlap is checked on the drawn boxes, the only place the screen width, the text size and the note's length meet.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { saveShot } from './support/shots.ts'

// Returns the senior dev's note on the page.
function devNote(page: Page): Locator {
  return page.getByRole('complementary', { name: 'Note from the senior dev' })
}

// Checks the page has no sideways scroll.
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

// Checks two drawn boxes do not overlap.
async function expectApart(a: Locator, b: Locator): Promise<void> {
  const x = (await a.boundingBox())!
  const y = (await b.boundingBox())!
  const apart = x.x + x.width <= y.x || y.x + y.width <= x.x || x.y + x.height <= y.y || y.y + y.height <= x.y
  expect(apart).toBe(true)
}

// Checks axe finds nothing on the page.
async function expectAxeClean(page: Page): Promise<void> {
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
}

// Checks the first map's note fits and passes axe, and Got it puts it away.
test('the first tutorial map shows the senior dev note and it fits', async ({ page }) => {
  await page.goto('/tests/e2e/map.html?tutorial')
  await expect(devNote(page)).toBeVisible()
  await expectNoSidewaysScroll(page)
  await expectAxeClean(page)
  await saveShot(page, 'tutorial-map-note')
  await devNote(page).getByRole('button', { name: 'Got it' }).click()
  await expect(devNote(page)).toHaveCount(0)
})

// Checks the moth fight's note sits apart from the hand and passes axe in both themes.
test('the moth fight note never overlaps the hand and passes axe in both themes', async ({ page }) => {
  await page.goto('/tests/e2e/fight.html')
  await expect(devNote(page)).toContainText('Play a card')
  await expectApart(devNote(page), page.getByRole('group', { name: 'Your hand' }))
  await expectNoSidewaysScroll(page)
  await expectAxeClean(page)
  await saveShot(page, 'tutorial-fight-note')
  await page.goto('/tests/e2e/fight.html?theme=afterHours')
  await expect(devNote(page)).toBeVisible()
  await expectAxeClean(page)
})

// Checks the first typed room's note sits apart from Run code and passes axe.
test('the first typed room note never overlaps Run code', async ({ page }) => {
  await page.goto('/tests/e2e/typed.html')
  await expect(devNote(page)).toContainText('int()')
  await expectApart(devNote(page), page.getByRole('button', { name: 'Run code' }))
  await expectNoSidewaysScroll(page)
  await expectAxeClean(page)
  await saveShot(page, 'tutorial-typed-note')
})
