/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the card fight screen in a real browser on laptop, tablet and phone sizes: the layout fits, the arena draws, a turn plays out, and a screenshot is kept of each.
 * Decision: The fight test page opens the real app on the tutorial's moth fight, so these checks run through the real game flow, the real Phaser arena and the site's Content Security Policy.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { saveShot } from './support/shots.ts'

// Checks the fight fits the screen, draws the arena, shows at most one accent and passes an axe check.
test('the moth fight fits the screen and passes an axe check', async ({ page }) => {
  await page.goto('/tests/e2e/fight.html')
  await expect(page.getByRole('heading', { level: 1, name: 'Infinite Loop Moth' })).toBeVisible()
  await expect(page.locator('.arena canvas')).toHaveCount(1)
  await expect(page.getByRole('group', { name: 'Your hand' }).getByRole('button').first()).toBeVisible()
  expect(await page.locator('[data-variant="accent"]').count()).toBeLessThanOrEqual(1)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'fight')
})

// Plays a card, ends the turn, and checks the turn plays out and the next turn starts.
test('playing a card and ending the turn plays the turn out', async ({ page }) => {
  await page.goto('/tests/e2e/fight.html')
  await expect(page.locator('.arena canvas')).toHaveCount(1)
  await page.locator('.card[data-playable="true"]').first().click()
  await expect(page.getByRole('region', { name: "This turn's program" }).locator('li')).toHaveCount(1)
  await page.getByRole('button', { name: 'End turn' }).click()
  await expect(page.locator('.program-lines li[aria-current="step"]')).toHaveCount(1)
  await saveShot(page, 'fight-playback')
  await expect(page.getByText('Turn 2')).toBeVisible({ timeout: 8000 })
  await expect(page.locator('.card[data-playable="true"]').first()).toBeFocused()
})

// Checks the after hours theme keeps the fight free of axe problems, contrast included.
test('the fight in the after hours theme passes an axe check', async ({ page }) => {
  await page.goto('/tests/e2e/fight.html?theme=afterHours')
  await expect(page.getByRole('heading', { level: 1, name: 'Infinite Loop Moth' })).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(30, 29, 27)')
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'fight-after-hours')
})
