/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.5
 * Intent: Checks the site loads on laptop, tablet and phone sizes, in each theme, and keeps a screenshot of each.
 * Decision: The first screen check every later step builds on: the page has its main heading, nothing scrolls sideways, no console error appears (a CSP block or a missing file would show up here), the fonts come from the site itself, and a saved theme and text size show on first paint. It also checks the files around the game (favicon, 404 page, no-JavaScript note, sharing tags) and the sharing card image, and that an answer to a repeat request still carries the isolation headers, since Safari checks a worker's COEP on that answer.
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { saveShot } from './support/shots.ts'

// Collects console errors and any request that leaves the site.
function watch(page: Page): { errors: string[]; offsite: string[] } {
  const seen = { errors: [] as string[], offsite: [] as string[] }
  page.on('console', (message) => {
    if (message.type() === 'error') seen.errors.push(message.text())
  })
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (!['localhost', '127.0.0.1'].includes(url.hostname) && !url.protocol.startsWith('data')) seen.offsite.push(request.url())
  })
  return seen
}

// Stores a save before the page loads, the way a returning player's browser would have it.
async function withSettings(page: Page, settings: Record<string, unknown>): Promise<void> {
  const save = {
    version: 2,
    provedTiers: [],
    bankedBounty: 0,
    perks: [],
    v1BankSeen: 0,
    settings: {
      difficulty: 'beginner',
      textScale: 1,
      reducedMotion: false,
      highContrast: false,
      theme: 'paper',
      sound: true,
      volume: 'medium',
      ...settings,
    },
  }
  await page.addInitScript((value) => window.localStorage.setItem('debug-dungeon:save:v2', value), JSON.stringify(save))
}

// Loads the home page, checks the heading, width, fonts and colors, and saves a screenshot.
test('home page shows the title with no sideways scroll or console errors', async ({ page }) => {
  const seen = watch(page)
  await page.goto('/')
  const heading = page.getByRole('heading', { level: 1, name: 'Debug Dungeon' })
  await expect(heading).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.fonts.check('1rem "Patrick Hand"'))).toBe(true)
  expect(await heading.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Patrick Hand')
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 241, 231)')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await saveShot(page, 'home')
  expect(seen.errors).toEqual([])
  expect(seen.offsite).toEqual([])
})

// Checks a saved after hours theme at the largest text size shows on load.
test('a saved after hours theme and large text show on load', async ({ page }) => {
  await withSettings(page, { theme: 'afterHours', textScale: 1.5 })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(30, 29, 27)')
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('27px')
  await saveShot(page, 'home-after-hours-large-text')
})

// Checks high contrast and reduced motion settings reach the page.
test('high contrast and reduced motion settings reach the page', async ({ page }) => {
  await withSettings(page, { highContrast: true, reducedMotion: true })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.dataset.contrast)).toBe('high')
  expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe('reduced')
  await saveShot(page, 'home-high-contrast')
})

// Checks the built site serves the favicon as an SVG.
test('the favicon is served as an SVG', async ({ request }) => {
  const response = await request.get('/favicon.svg')
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('image/svg+xml')
})

// Checks the 404 page renders on its own with one way home and no console errors.
test('the 404 page renders with a link home', async ({ page }) => {
  const seen = watch(page)
  await page.goto('/404.html')
  await expect(page.getByRole('heading', { level: 1, name: "This page isn't in the dungeon." })).toBeVisible()
  const home = page.getByRole('link', { name: 'Back to Debug Dungeon' })
  await expect(home).toHaveAttribute('href', '/')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await saveShot(page, '404')
  expect(seen.errors).toEqual([])
})

// Checks the served page carries the no-JavaScript note. Chromium's switch for turning scripts off doesn't change how the page is parsed, so the note is checked in the HTML the site sends.
test('the served page has the no-JavaScript note', async ({ request }) => {
  const html = await (await request.get('/')).text()
  expect(html).toMatch(/<noscript>[\s\S]*Debug Dungeon needs JavaScript to run\.[\s\S]*<\/noscript>/)
})

// Checks the sharing tags reach the built page.
test('the built page carries the sharing tags', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://dungeon.michaeljsoto.com/social.png')
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image')
})

// Checks the built site serves the sharing card as a PNG.
test('the sharing card is served as a PNG', async ({ request }) => {
  const response = await request.get('/social.png')
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('image/png')
})

// Checks a repeat request answered with 304 Not Modified still sends COOP and COEP, which Safari checks when it loads the same worker again.
test('a not modified answer keeps the isolation headers', async ({ request }) => {
  const first = await request.get('/favicon.svg')
  const etag = first.headers()['etag']
  expect(etag).toBeTruthy()
  const again = await request.get('/favicon.svg', { headers: { 'if-none-match': etag } })
  expect(again.status()).toBe(304)
  expect(again.headers()['cross-origin-embedder-policy']).toBe('require-corp')
  expect(again.headers()['cross-origin-opener-policy']).toBe('same-origin')
})
