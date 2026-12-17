/*
 * Programmer: Michael Soto
 * Date: 2026-12-17
 * Version: 1.5
 * Intent: Checks the screens between rooms in a real browser on laptop, tablet and phone sizes: each fits with no sideways scroll, shows at most one accent, passes an axe check in both themes, keeps every button and card big enough to tap, and a screenshot is kept of each. The between floors screen is also checked at 360 px wide with the largest text and high contrast, where the senior dev's longest line must wrap inside its note and the heal line must keep its HP pair on one row, and its heal line must be no wider than the note above it. The Repo's code examples are checked at 360 px with the largest text, where each line's code must start on that line's first row, a wrapped line must carry on right of its own code and never read as a dedent, no wrap may split a name, a number or a string or leave a comment's # alone at the end of a row, and no row may run past its example's edge.
 * Decision: The between rooms test page opens each screen from the same fixed-seed run, so every device sees the same state. Buying in the shop is checked here too, since it is the one screen where a press changes the page in place and the layout must still hold afterwards.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { splitAcrossRows } from './support/rows.ts'
import { saveShot } from './support/shots.ts'

/** An HP pair in words, such as "32 of 40", whatever space joins it. */
const HP_PAIR = /\d+\s+of\s+\d+/

/** The pieces of a code example a wrap must never split: a string or a name or number, each with any brackets that close straight after it. */
const CODE_PIECE = /"[^"]*"[)\]]*|'[^']*'[)\]]*|-?\w+[)\]]*/

/** The start of a comment in a code example: its # and the first word after it, which must share a row so the # never ends one alone. */
const COMMENT_START = /#\s*\S+/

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

// Checks the walk down's heal line at 360 px with the largest text keeps "32 of 40" on one row, where it once wrapped as "32" and "of 40".
test('the between floors heal line keeps its HP pair on one row at 360 px and the largest text', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await open(page, 'betweenFloors&scale=1.5', 'Floor 1 cleared')
  const heal = page.locator('p', { hasText: "you'll start floor 2 with" })
  await expect(heal).toHaveCount(1)
  expect(await splitAcrossRows(heal, HP_PAIR)).toEqual([])
})

// Checks the walk down's heal line is no wider than the senior dev's note above it, so the column keeps one right edge at every size.
test('the between floors heal line is no wider than the note above it', async ({ page }) => {
  await open(page, 'betweenFloors', 'Floor 1 cleared')
  const note = (await page.getByRole('complementary', { name: 'Note from the senior dev' }).boundingBox())!
  const heal = (await page.locator('p', { hasText: "you'll start floor 2 with" }).boundingBox())!
  expect(heal.x + heal.width).toBeLessThanOrEqual(note.x + note.width + 0.5)
})

// Checks The Repo's code examples at 360 px with the largest text: lines do wrap there, every line's code starts on that line's first row (never after a row of bare indent), and every wrapped piece starts right of where its own line's code starts, so no wrap reads as a dedent.
test("The Repo's code examples keep their indent when they wrap at 360 px and the largest text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/tests/e2e/between.html?screen=repo&proved=1,2,3,4,5,6&scale=1.5')
  await expect(page.getByRole('heading', { level: 2, name: 'Perks' })).toBeVisible()
  await expectNoSidewaysScroll(page)
  const lines = await page.locator('.ref-line').evaluateAll((els) =>
    els.map((el) => {
      const codeEl = el.querySelector('.ref-code')
      const code = codeEl?.firstChild
      if (codeEl === null || !(code instanceof Text)) return { text: '', wrapped: false, onFirstRow: true, codeLeft: 0, pieceLefts: [] as number[] }
      const range = document.createRange()
      range.setStart(code, 0)
      range.setEnd(code, 1)
      const first = range.getBoundingClientRect()
      const rowBottom = el.getBoundingClientRect().top + parseFloat(getComputedStyle(el).lineHeight)
      range.selectNodeContents(codeEl)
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

// Checks The Repo's code examples at 360 px with the largest text never wrap inside a name, a number or a string, never leave a comment's # alone at the end of a row, and never run past their own edge, where print("low") once wrapped as print("lo and w"), a # once ended a row with its 3 on the next, and a comment kept whole once ran out of its example.
test("The Repo's code examples wrap only between pieces and stay inside their edge at 360 px and the largest text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/tests/e2e/between.html?screen=repo&proved=1,2,3,4,5,6&scale=1.5')
  await expect(page.getByRole('heading', { level: 2, name: 'Perks' })).toBeVisible()
  expect(await splitAcrossRows(page.locator('.ref-code'), CODE_PIECE)).toEqual([])
  expect(await splitAcrossRows(page.locator('.ref-code'), COMMENT_START)).toEqual([])
  const outside = await page.locator('.ref-example').evaluateAll((blocks) =>
    blocks.flatMap((block) => {
      const edge = block.getBoundingClientRect().right - parseFloat(getComputedStyle(block).paddingRight)
      const range = document.createRange()
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
      const past: string[] = []
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const text = node.textContent ?? ''
        for (let i = 0; i < text.length; i++) {
          if (/\s/.test(text[i])) continue
          range.setStart(node, i)
          range.setEnd(node, i + 1)
          if (range.getBoundingClientRect().right > edge + 0.5) past.push(text)
        }
      }
      return [...new Set(past)]
    }),
  )
  expect(outside).toEqual([])
})
