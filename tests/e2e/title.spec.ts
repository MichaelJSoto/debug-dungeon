/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.3
 * Intent: Checks the title and settings screens in a real browser on laptop, tablet and phone sizes, and keeps a screenshot of each; that Go to The Repo loads The Repo's own lazy part under the site's real policy and comes back; and that sound loads its own lazy part on the first press with no errors and keeps its controls in view at 360 px and the largest text.
 * Decision: A setting is changed through the screen, then the page is reloaded, so the test covers the whole path from a tap to the save and back. Version 1.3 (stage 7): Done is checked to stay on a phone's screen without covering a choice.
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

// Checks Done is on screen from the moment Settings opens on a phone, at the normal and the largest text, and never covers the last choice or one the keyboard reaches.
test('Done stays in reach in Settings on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const scale of ['1', '1.5']) {
    await page.goto(`/?scale=${scale}`)
    await page.getByRole('button', { name: 'Settings' }).click()
    const done = page.getByRole('button', { name: 'Done' })
    await expect(done, `Done at text size ${scale}`).toBeInViewport({ ratio: 1 })
    // Gives how far the bottom of the last volume sits above the top of Done's bar.
    const clear = () =>
      page.evaluate(() => {
        const last = [...document.querySelectorAll('.choice')].at(-1)!.getBoundingClientRect()
        return document.querySelector('.settings-done')!.getBoundingClientRect().top - last.bottom
      })
    await page.getByRole('radio', { name: 'Loud' }).focus()
    expect(await clear(), `the last volume above Done once it has focus at text size ${scale}`).toBeGreaterThanOrEqual(0)
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    await expect(done).toBeInViewport({ ratio: 1 })
    expect(await clear(), `the last volume above Done at the end of the page at text size ${scale}`).toBeGreaterThanOrEqual(0)
  }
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

// Checks the first press fetches the sound part under the site's real policy, and turning sound off and on and changing the volume raise no errors.
test('sound loads on the first press and its settings raise no errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  const sound = page.waitForResponse((response) => /\/assets\/sfx-[^/]+\.js$/.test(new URL(response.url()).pathname))
  await page.getByRole('button', { name: 'Settings' }).click()
  expect((await sound).status()).toBe(200)
  await page.getByRole('radio', { name: 'Loud' }).check()
  await page.getByRole('checkbox', { name: /Sound effects/ }).uncheck()
  await page.getByRole('checkbox', { name: /Sound effects/ }).check()
  await expect(page.getByRole('radio', { name: 'Loud' })).toBeChecked()
  expect(errors).toEqual([])
})

// Checks the sound and volume controls fit a 360 px screen at the largest text size in high contrast, with no sideways scroll and nothing axe can find.
test('settings at 360 px and the largest text keep Sound and Volume in view', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('checkbox', { name: /High contrast/ }).check()
  await page.getByRole('radio', { name: 'Largest' }).check()
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('27px')
  for (const name of ['Sound', 'Volume']) {
    const group = page.getByRole('group', { name })
    await group.scrollIntoViewIfNeeded()
    const box = await group.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(360)
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'title-settings-sound-360')
})
