/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.3
 * Intent: Checks the screens between rooms in a real browser on laptop, tablet and phone sizes: each fits with no sideways scroll, shows at most one accent, passes an axe check in both themes, keeps every button and card big enough to tap, and a screenshot is kept of each. The between floors screen is also checked at 360 px wide with the largest text and high contrast, where the senior dev's longest line must wrap inside its note, and The Repo's code examples are checked at 360 px with the largest text, where each line's code must start on that line's first row and a wrapped line must carry on right of its own code and never read as a dedent.
 * Decision: The between rooms test page opens each screen from the same fixed-seed run, so every device sees the same state. Buying in the shop is checked here too, since it is the one screen where a press changes the page in place and the layout must still hold afterwards.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { saveShot } from './support/shots.ts'

/** Each screen with the heading it opens on. */
const SCREENS = [
  { screen: 'report', heading: null },
  { screen: 'reward', heading: 'Pick a card' },
  { screen: 'shop', heading: 'Shop' },
  { screen: 'rest', heading: 'Rest' },
  { screen: 'betweenFloors', heading: 'Floor 1 cleared' },
  { screen: 'runEnd', heading: 'Run over' },
  { screen: 'runEnd&won', heading: 'Run won' },
] as const

// Checks the page has no sideways scroll.
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

// Checks every button on the page, cards included, is at least 44 by 44 px.
async function expectTappable(page: Page): Promise<void> {
  const boxes = await page.locator('main button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))
  for (const box of boxes) {
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
  }
}

// Opens a screen and waits for its heading.
async function open(page: Page, query: string, heading: string | null): Promise<void> {
  await page.goto(`/tests/e2e/between.html?screen=${query}`)
  const h1 = page.getByRole('heading', { level: 1 })
  await expect(h1).toBeVisible()
  if (heading) await expect(h1).toHaveText(heading)
}

for (const { screen, heading } of SCREENS) {
  // Checks this screen fits, has at most one accent, keeps targets tappable and passes axe in both themes.
  test(`the ${screen.replace('&', ' ')} screen fits and passes an axe check in both themes`, async ({ page }) => {
    const name = screen.replace('&', '-')
    await open(page, screen, heading)
    expect(await page.locator('[data-variant="accent"]').count()).toBeLessThanOrEqual(1)
    await expectNoSidewaysScroll(page)
    await expectTappable(page)
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
    await saveShot(page, `between-${name}`)
    await open(page, `${screen}&theme=afterHours`, heading)
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
    await open(page, `${screen}&scale=1.5`, heading)
    await expectNoSidewaysScroll(page)
  })
}

// Buys a card, then opens the remove list, and checks the shop still fits and passes axe.
test('buying in the shop updates the page in place and it still fits', async ({ page }) => {
  await open(page, 'shop', 'Shop')
  const forSale = page.getByRole('group', { name: 'Cards for sale' }).getByRole('button')
  await expect(forSale).toHaveCount(3)
  await forSale.first().click()
  await expect(forSale).toHaveCount(2)
  await expect(page.getByText('Bug Bounty 25', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Remove a card (25)' }).click()
  await expect(page.getByRole('group', { name: 'Cards you can remove' }).getByRole('button')).toHaveCount(11)
  await expectNoSidewaysScroll(page)
  await expectTappable(page)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'between-shop-remove')
})

// Picks a reward card and checks Add to deck becomes the one accent.
test('picking a reward card makes Add to deck the one accent', async ({ page }) => {
  await open(page, 'reward', 'Pick a card')
  expect(await page.locator('[data-variant="accent"]').count()).toBe(0)
  await page.getByRole('group', { name: 'Cards on offer' }).getByRole('button').first().click()
  await expect(page.locator('[data-variant="accent"]')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Add to deck' })).toHaveAttribute('data-variant', 'accent')
  await saveShot(page, 'between-reward-picked')
})

// Checks the between floors screen at 360 px wide with the largest text and high contrast: no sideways scroll, every note line wraps inside the note, one accent, and axe passes.
test('the between floors screen fits 360 px at the largest text in high contrast', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await open(page, 'betweenFloors&scale=1.5&contrast=high', 'Floor 1 cleared')
  await expectNoSidewaysScroll(page)
  await expectTappable(page)
  const note = page.getByRole('complementary', { name: 'Note from the senior dev' })
  const box = (await note.boundingBox())!
  for (const line of await note.locator('p').all()) {
    const lineBox = (await line.boundingBox())!
    expect(lineBox.x).toBeGreaterThanOrEqual(box.x)
    expect(lineBox.x + lineBox.width).toBeLessThanOrEqual(box.x + box.width + 0.5)
    expect(await line.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  }
  expect(box.x + box.width).toBeLessThanOrEqual(360)
  await expect(page.locator('[data-variant="accent"]')).toHaveCount(1)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'between-floors-360-large-contrast')
})

// Checks The Repo's code examples at 360 px with the largest text: lines do wrap there, every line's code starts on that line's first row (never after a row of bare indent), and every wrapped piece starts right of where its own line's code starts, so no wrap reads as a dedent.
test("The Repo's code examples keep their indent when they wrap at 360 px and the largest text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/tests/e2e/between.html?screen=repo&proved=1,2,3,4,5,6&scale=1.5')
  await expect(page.getByRole('heading', { level: 2, name: 'Perks' })).toBeVisible()
  await expectNoSidewaysScroll(page)
  const lines = await page.locator('.ref-line').evaluateAll((els) =>
    els.map((el) => {
      const code = el.querySelector('.ref-code')?.firstChild
      if (!(code instanceof Text)) return { text: '', wrapped: false, onFirstRow: true, codeLeft: 0, pieceLefts: [] as number[] }
      const range = document.createRange()
      range.setStart(code, 0)
      range.setEnd(code, 1)
      const first = range.getBoundingClientRect()
      const rowBottom = el.getBoundingClientRect().top + parseFloat(getComputedStyle(el).lineHeight)
      range.setEnd(code, code.data.length)
      const rects = [...range.getClientRects()].filter((r) => r.width > 0)
      const pieceLefts = rects.filter((r) => r.top > first.top + 1).map((r) => r.left)
      return { text: el.textContent!, wrapped: pieceLefts.length > 0, onFirstRow: first.top < rowBottom - 1, codeLeft: first.left, pieceLefts }
    }),
  )
  expect(lines.some((line) => line.wrapped)).toBe(true)
  for (const line of lines) {
    expect(line.onFirstRow, line.text).toBe(true)
    for (const left of line.pieceLefts) expect(left, line.text).toBeGreaterThan(line.codeLeft + 1)
  }
  await saveShot(page, 'repo-examples-360-large')
})
