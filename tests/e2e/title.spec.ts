/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Checks the title and settings screens in a real browser on laptop, tablet and phone sizes, and keeps a screenshot of each; and that Go to The Repo loads The Repo's own lazy part under the site's real policy and comes back.
 * Decision: A setting is changed through the screen, then the page is reloaded, so the test covers the whole path from a tap to the save and back.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { saveShot } from './support/shots.ts'

// Checks the title has one accent action, no accessibility problems axe can find, and saves a screenshot.
test('title screen has one accent action and passes an axe check', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Debug Dungeon' })).toBeVisible()
  await expect(page.locator('[data-variant="accent"]')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Start your first day' })).toBeVisible()
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'title')
})

// Switches to the after hours theme in settings, reloads, and checks the theme stayed.
test('a theme picked in settings is still there after a reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeFocused()
  await page.getByRole('radio', { name: /After hours/ }).check()
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(30, 29, 27)')
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'title-settings')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Debug Dungeon' })).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(30, 29, 27)')
})

// Checks the settings view at the largest text size still fits the screen width.
test('settings at the largest text size never scroll sideways', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('radio', { name: 'Largest' }).check()
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('27px')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await saveShot(page, 'title-settings-largest')
})

// Checks the difficulty pick opens with Beginner chosen and Start run as the accent.
test('the difficulty pick opens on Beginner', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Skip the tutorial' }).click()
  await expect(page.getByRole('radio', { name: /Beginner/ })).toBeChecked()
  await expect(page.locator('[data-variant="accent"]')).toHaveText(['Start run'])
  await saveShot(page, 'title-difficulty')
})

// Checks Go to The Repo loads The Repo's lazy part on the real page, with its policy on, and Back to the title returns.
test('Go to The Repo opens The Repo and Back returns to the title', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Go to The Repo' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Perks' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'The Repo' })).toBeFocused()
  await expect(page.locator('[data-variant="accent"]')).toHaveCount(1)
  await page.getByRole('button', { name: 'Back to the title' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Debug Dungeon' })).toBeVisible()
})
