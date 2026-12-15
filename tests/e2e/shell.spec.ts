/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the site loads on laptop, tablet and phone sizes and keeps a screenshot of each.
 * Decision: The first screen check every later step builds on: the page has its main heading, nothing scrolls sideways, and no console error appears (a CSP block or a missing file would show up here).
 */
import { expect, test } from '@playwright/test'
import { saveShot } from './support/shots.ts'

// Loads the home page, checks the heading and the width, and saves a screenshot.
test('home page shows the title with no sideways scroll or console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Debug Dungeon' })).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await saveShot(page, 'home')
  expect(errors).toEqual([])
})
