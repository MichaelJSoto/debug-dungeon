/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: Browser checks for the fight arena: Phaser loads under the site's Content Security Policy, every bug draws, the floor 2 bugs draw at 360 pixels wide as well as on a desktop, a turn plays without errors, and the canvas stays out of the way of screen readers and taps.
 * Decision: Runs on the bare arena test page under vite preview with the real headers, and keeps a screenshot of every bug for review, since how a sketch looks can only be judged by eye. The floor 2 bugs are also drawn on a 360 pixel wide page, the narrowest phone the game supports, so a shape that only crowds the edge when small shows up in review. Version 1.2 (stage 5, Task 7): floor 3's six bugs draw at 360 pixels wide too, and the block step says shield, as the fight now says it, since a with block's upgrade shields as well as try.
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { SKETCHES } from '../../src/arena/sketches.ts'
import type { StageStep } from '../../src/arena/types.ts'
import { saveShot } from './support/shots.ts'

const errors = new WeakMap<Page, string[]>()

/** The arena subjects floor 2 adds, drawn again at 360 pixels wide. */
const FLOOR_2_SUBJECTS = ['indentationImp', 'raceConditionRats', 'typeErrorToad', 'scopeCreep', 'spiderEggs', 'spaghettiHydra'] as const

/** The arena subjects floor 3 adds, drawn again at 360 pixels wide. */
const FLOOR_3_SUBJECTS = ['stackOverflowOgre', 'heisenbug', 'recursionWraith', 'boilerplateGolem', 'danglingFileGhost', 'memoryLeak'] as const

// Collects console errors and opens the arena test page, waiting until Phaser has started.
test.beforeEach(async ({ page }) => {
  const seen: string[] = []
  errors.set(page, seen)
  page.on('console', (m) => {
    if (m.type() === 'error') seen.push(m.text())
  })
  page.on('pageerror', (e) => seen.push(e.message))
  await page.goto('/tests/e2e/arena.html')
  await page.waitForFunction(() => window.arena !== undefined)
  await page.evaluate(() => window.arena.ready)
  await expect(page.locator('#stage canvas')).toHaveCount(1)
})

// Fails any test whose page logged an error, such as a Content Security Policy block.
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([])
})

// Checks the canvas is hidden from screen readers and lets taps through to the page.
test('the arena canvas is decoration only', async ({ page }) => {
  const canvas = page.locator('#stage canvas')
  await expect(canvas).toHaveAttribute('aria-hidden', 'true')
  expect(await canvas.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none')
})

// Shows every bug and the senior dev in turn and saves a screenshot of each.
test('every bug draws', async ({ page }) => {
  for (const id of Object.keys(SKETCHES)) {
    await page.evaluate((bugId) => window.arena.send({ kind: 'show', bugId: bugId as never }), id)
    await page.waitForTimeout(150)
    await saveShot(page, `arena-${id}`)
  }
})

// Runs the floor 2 captures on a page the width of a small phone; the desktop captures come from every bug draws above.
test.describe('at 360 pixels wide', () => {
  test.use({ viewport: { width: 360, height: 780 } })

  // Shows each floor 2 and floor 3 bug on a 360 pixel wide page, checks the stage fits with no sideways scroll, and saves a screenshot of each.
  test('the floor 2 and floor 3 bugs draw on a small phone', async ({ page }) => {
    const box = await page.locator('#stage').boundingBox()
    expect(box?.width).toBeLessThanOrEqual(360)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    for (const id of [...FLOOR_2_SUBJECTS, ...FLOOR_3_SUBJECTS]) {
      expect(SKETCHES[id], id).toBeDefined()
      await page.evaluate((bugId) => window.arena.send({ kind: 'show', bugId: bugId as never }), id)
      await page.waitForTimeout(150)
      await saveShot(page, `arena-360-${id}`)
    }
  })
})

// Plays a short turn, including a squash, in both themes and with reduced motion, with no errors.
test('a turn plays in both themes and with reduced motion', async ({ page }) => {
  const turn: StageStep[] = [
    { kind: 'highlight', line: 0, ms: 200, say: 'Running print("hit").' },
    { kind: 'hitBug', amount: 3, ms: 200, say: 'print("hit") hits the Syntax Slug for 3.' },
    { kind: 'healBug', amount: 2, ms: 200, say: 'The Syntax Slug heals 2.' },
    { kind: 'bugTurn', ms: 200, say: "The Syntax Slug's turn." },
    { kind: 'hitPlayer', amount: 4, ms: 200, say: 'The Syntax Slug hits you for 4.' },
    { kind: 'blocked', ms: 200, say: 'Your shield catches the hit.' },
    { kind: 'fizzle', line: 0, reason: 'It did nothing.', ms: 200, say: 'It did nothing.' },
    { kind: 'squashed', ms: 200, say: 'squash() flattens the Syntax Slug.' },
  ]
  // Plays every step of the turn with a pause between steps.
  const playTurn = async () => {
    await page.evaluate(() => window.arena.send({ kind: 'show', bugId: 'syntaxSlug' }))
    for (const step of turn) {
      await page.evaluate((s) => window.arena.send({ kind: 'step', step: s }), step)
      await page.waitForTimeout(step.ms)
    }
  }
  await playTurn()
  await page.evaluate(() => window.arena.afterHours())
  await playTurn()
  await saveShot(page, 'arena-after-hours-squashed')
  await page.evaluate(() => window.arena.reducedMotion())
  await playTurn()
})

// Checks destroying the arena removes its canvas.
test('destroy removes the canvas', async ({ page }) => {
  await page.evaluate(() => window.arena.destroy())
  await expect(page.locator('#stage canvas')).toHaveCount(0)
})
