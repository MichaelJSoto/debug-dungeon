/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.4
 * Intent: Checks the floor map in a real browser on laptop, tablet and phone sizes: it fits with no sideways scroll, rooms never overlap and are big enough to tap, the arrow keys move between the rooms ahead, the deck opens, entering a room opens its fight, and a screenshot is kept of each.
 * Decision: The map test page opens a fixed-seed run just after its first fight, so every device sees the same floor with two rooms open: an elite on the left and a fight on the right. Overlap is checked on the drawn boxes, which is the only place the text size and the screen width meet. Version 1.2 (stage 6, Task 11): the open deck is measured on a 360 px phone, plain and at text size 1.5: its cards share one width of about half the list, and none spills its words. Version 1.3 (stage 6, Task 11): with two rooms open the map shows no accent and both rooms wear a solid 3 px edge, the arrow key check picks the left and right rooms by where they are drawn, and Settings opens from the map, changes the text size and comes back with focus on Settings. Version 1.4 (stage 7): every room's word is counted on its drawn lines on three phone widths at the largest text.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { saveShot } from './support/shots.ts'

// Checks no two room buttons overlap and each is at least 44 by 44 px.
async function expectRoomsApart(page: Page): Promise<void> {
  const boxes = await page.locator('.room').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))
  for (const box of boxes) {
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]
      const b = boxes[j]
      const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
      expect(apart, `rooms ${i} and ${j} overlap`).toBe(true)
    }
  }
}

// Checks the page has no sideways scroll.
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

// Checks the map fits, rooms are apart, axe finds nothing, and with two rooms to pick from neither takes the accent while both wear the same solid 3 px ink edge.
test('the floor map fits the screen and passes an axe check', async ({ page }) => {
  await page.goto('/tests/e2e/map.html')
  await expect(page.getByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeVisible()
  await expect(page.locator('.map-lines path')).not.toHaveCount(0)
  expect(await page.locator('[data-variant="accent"]').count()).toBe(0)
  const edges = await page.locator('.room[data-state="next"]').evaluateAll((els) => els.map((el) => [getComputedStyle(el).borderTopStyle, getComputedStyle(el).borderTopWidth]))
  expect(edges).toEqual([
    ['solid', '3px'],
    ['solid', '3px'],
  ])
  await expectNoSidewaysScroll(page)
  await expectRoomsApart(page)
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'map')
})

// Checks the largest text size still fits with no overlap, and the tutorial's long path, under its own heading, fits too.
test('the map fits at text size 1.5 and on the tutorial path', async ({ page }) => {
  await page.goto('/tests/e2e/map.html?scale=1.5')
  await expect(page.getByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeVisible()
  await expectNoSidewaysScroll(page)
  await expectRoomsApart(page)
  await saveShot(page, 'map-large-text')
  await page.goto('/tests/e2e/map.html?tutorial')
  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await expect(page.locator('.room')).toHaveCount(7)
  await expectNoSidewaysScroll(page)
  await expectRoomsApart(page)
  await saveShot(page, 'map-tutorial')
})

// Checks every room's word stays on one line on a phone at the largest text, on a floor and on the tutorial path, where "Fight" once ran down five lines a letter at a time.
test('room names stay whole on a phone at the largest text', async ({ page }) => {
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 740 })
    for (const look of ['?scale=1.5', '?tutorial&scale=1.5']) {
      await page.goto(`/tests/e2e/map.html${look}`)
      await expect(page.locator('.room').first()).toBeVisible()
      const broken = await page.locator('.room').evaluateAll((rooms) =>
        rooms.flatMap((room) => {
          const word = room.querySelector('.room-word')!
          const range = document.createRange()
          range.selectNodeContents(word)
          const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
          const spills = room.scrollWidth > room.clientWidth
          return lines > 1 || spills ? [`${word.textContent} on ${lines} lines${spills ? ', past its room' : ''}`] : []
        }),
      )
      expect(broken, `${look} at ${width} px`).toEqual([])
      await expectNoSidewaysScroll(page)
      await expectRoomsApart(page)
    }
  }
})

// Moves between the two open rooms with the arrow keys, opens the deck, then enters a room.
test('arrow keys move between rooms and entering one opens its fight', async ({ page }) => {
  await page.goto('/tests/e2e/map.html')
  const open = page.locator('.room[data-state="next"]')
  await expect(open).toHaveCount(2)
  const lefts = await open.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().left))
  const [left, right] = lefts[0] < lefts[1] ? [open.first(), open.nth(1)] : [open.nth(1), open.first()]
  await left.focus()
  await page.keyboard.press('ArrowRight')
  await expect(right).toBeFocused()
  await page.getByRole('button', { name: 'Deck, 10 cards' }).click()
  await expect(page.getByRole('list', { name: 'Your deck' }).getByRole('listitem')).toHaveCount(10)
  await page.getByRole('button', { name: 'Deck, 10 cards' }).click()
  await page.getByRole('button', { name: 'Fight room, next' }).click()
  await expect(page.locator('.arena canvas')).toHaveCount(1)
})

// Checks the open deck on a 360 px phone, plain and at text size 1.5: every card is the same width, each takes about half the list, and no card's words run past it, where the cards once shrank to slivers with their words broken letter by letter.
test('the deck list shows readable cards on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  for (const look of ['', '?scale=1.5']) {
    await page.goto(`/tests/e2e/map.html${look}`)
    await page.getByRole('button', { name: 'Deck, 10 cards' }).click()
    const list = page.getByRole('list', { name: 'Your deck' })
    await expect(list.getByRole('listitem')).toHaveCount(10)
    const seen = await list.evaluate((ul) => {
      const width = ul.getBoundingClientRect().width
      const cards = [...ul.querySelectorAll('.card')].map((card) => ({ width: card.getBoundingClientRect().width, spills: card.scrollWidth > card.clientWidth + 1 }))
      return { width, cards, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth }
    })
    const widths = seen.cards.map((c) => c.width)
    expect(Math.max(...widths) - Math.min(...widths), `${look || 'plain'}: cards differ in width`).toBeLessThanOrEqual(1)
    expect(Math.min(...widths), `${look || 'plain'}: a card's share of the list`).toBeGreaterThanOrEqual(seen.width * 0.45)
    expect(seen.cards.filter((c) => c.spills), `${look || 'plain'}: cards whose words run past them`).toEqual([])
    expect(seen.sideways).toBeLessThanOrEqual(0)
  }
  await saveShot(page, 'map-deck-large-text')
})

// Checks the after hours theme keeps the map free of axe problems, contrast included.
test('the map in the after hours theme passes an axe check', async ({ page }) => {
  await page.goto('/tests/e2e/map.html?theme=afterHours')
  await expect(page.getByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(30, 29, 27)')
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'map-after-hours')
})

// Checks the map's Settings opens mid-run and Done comes back to the map, with focus on Settings, so the text size can change without leaving the run.
test('Settings opens from the map and comes back', async ({ page }) => {
  await page.goto('/tests/e2e/map.html')
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Settings' })).toBeFocused()
  await page.getByRole('radio', { name: /Largest/ }).check()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused()
  await expect(page.locator('.room')).toHaveCount(8)
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('27px')
})
