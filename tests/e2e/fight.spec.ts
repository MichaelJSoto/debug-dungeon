/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: Checks the card fight screen in a real browser on laptop, tablet and phone sizes: the layout fits, the arena draws, a turn plays out, and a screenshot is kept of each; with the Linter perk, the taller bug header still leaves a card and End turn on screen.
 * Decision: The fight test page opens the real app on the tutorial's moth fight, so these checks run through the real game flow, the real Phaser arena and the site's Content Security Policy. The fight screen now loads on its own after the page, so a key press waits for the moth's note and a playable card first; a player can't press before the screen is there, and a press sent earlier would be lost.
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

/** Short screens that real players have: a phone with the browser's bars showing, a small phone, and two laptop windows. */
const SHORT_SCREENS = [
  { width: 390, height: 664 },
  { width: 375, height: 635 },
  { width: 1280, height: 720 },
  { width: 1366, height: 650 },
]

// Checks the hand can be seen and End turn pressed with no scrolling, on each device and on short screens.
test('a card and End turn are on screen without scrolling', async ({ page }) => {
  const device = page.viewportSize()!
  for (const size of [device, ...SHORT_SCREENS]) {
    await page.setViewportSize(size)
    await page.goto('/tests/e2e/fight.html')
    await expect(page.locator('.arena canvas')).toHaveCount(1)
    const name = `${size.width} by ${size.height}`
    const endTurn = page.getByRole('button', { name: 'End turn' })
    await expect(endTurn, `End turn under the note at ${name}`).toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: 'Got it' }).click()
    await expect(endTurn, `End turn at ${name}`).toBeInViewport({ ratio: 1 })
    // Measures how much of the first card shows above the bottom of the screen, and above End turn's bar when the bar is pinned over the hand.
    const shows = await page.evaluate(() => {
      const card = document.querySelector('.hand .card')!.getBoundingClientRect()
      const end = document.querySelector('.end-bar')!.getBoundingClientRect()
      const floor = end.left < card.right ? Math.min(innerHeight, end.top) : innerHeight
      return floor - card.top
    })
    expect(shows, `the first card's visible height at ${name}`).toBeGreaterThanOrEqual(110)
  }
})

// Checks the Linter's two-move header still leaves a card and End turn on screen with no scrolling, on each device and on short screens.
test('with the Linter, a card and End turn are on screen without scrolling', async ({ page }) => {
  const device = page.viewportSize()!
  for (const size of [device, ...SHORT_SCREENS]) {
    await page.setViewportSize(size)
    await page.goto('/?seed=e2e-screens&room=start&perks=linter')
    await expect(page.locator('.arena canvas')).toHaveCount(1)
    await expect(page.locator('.bug-header .intent')).toHaveCount(2)
    const name = `${size.width} by ${size.height}`
    await expect(page.getByRole('button', { name: 'End turn' }), `End turn at ${name}`).toBeInViewport({ ratio: 1 })
    // Measures how much of the first card shows above the bottom of the screen, and above End turn's bar when the bar is pinned over the hand.
    const shows = await page.evaluate(() => {
      const card = document.querySelector('.hand .card')!.getBoundingClientRect()
      const end = document.querySelector('.end-bar')!.getBoundingClientRect()
      const floor = end.left < card.right ? Math.min(innerHeight, end.top) : innerHeight
      return floor - card.top
    })
    expect(shows, `the first card's visible height with the Linter at ${name}`).toBeGreaterThanOrEqual(110)
  }
  await saveShot(page, 'fight-linter')
})

// Checks End turn can be pressed with no scrolling while each of the tutorial's fight notes is open, since some run longer than others.
test('End turn is on screen under every tutorial fight note', async ({ page }) => {
  const device = page.viewportSize()!
  for (const size of [device, ...SHORT_SCREENS]) {
    await page.setViewportSize(size)
    const name = `${size.width} by ${size.height}`
    const endTurn = page.getByRole('button', { name: 'End turn' })
    for (const room of ['tut-moth', 'tut-beetle']) {
      await page.goto(`/?tutorial&room=${room}`)
      await expect(page.locator(`[data-note="${room}"]`)).toBeVisible()
      await expect(endTurn, `End turn under the ${room} note at ${name}`).toBeInViewport({ ratio: 1 })
    }
    await page.goto('/?tutorial&room=tut-moth')
    await expect(page.locator('[data-note="tut-moth"]')).toBeVisible()
    await expect(page.locator('.hand .card[data-playable="true"]').first()).toBeVisible()
    await page.keyboard.press('1')
    await expect(page.locator('[data-note="tut-moth-intent"]')).toBeVisible()
    await expect(endTurn, `End turn under the second moth note at ${name}`).toBeInViewport({ ratio: 1 })
  }
})

// Checks code on the cards is drawn character by character, so a beginner sees what they would type.
test('card code does not join symbols', async ({ page }) => {
  await page.goto('/tests/e2e/fight.html')
  const code = page.locator('.card-code').first()
  await expect(code).toBeVisible()
  expect(await code.evaluate((el) => getComputedStyle(el).fontVariantLigatures)).toBe('none')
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
