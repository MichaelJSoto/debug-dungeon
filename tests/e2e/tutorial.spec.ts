/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.3
 * Intent: Checks the senior dev's tutorial notes in a real browser on laptop, tablet and phone sizes: on the first map, in the moth fight and in the first typed room, each note fits with no sideways scroll, never overlaps the hand or Run code, passes an axe check in both themes, and a screenshot is kept of each. In a browser that can't run Python, Pass on this room fits at 360 px and text size 1.5, passes axe on paper, after hours and high contrast, and the whole first day can be finished by passing its typed rooms, with Pyodide never asked for.
 * Decision: The map, fight and typed test pages already open the tutorial, so this uses them as they are; overlap is checked on the drawn boxes, the only place the screen width, the text size and the note's length meet. The no-Python checks use the real game page with the test build's start parameters, since the test pages pick their own runner; Python is hidden by taking WebAssembly off the page, the same check a real old browser fails, and the axe check there turns off the page's Content Security Policy as the accessibility spec does, while the first day keeps it on and watches for its messages. The whole first day is long, so it runs on the laptop and the phone, one of each way of pressing. Version 1.2 (stage 5, Task 10 fix round 3): the first typed room also shows the Rubber Duck's gift note, a second note region, and a role search matches any part of a name unless told to match it exactly, so the lesson note is found by its exact name; the gift note's name no longer contains the lesson note's either. Version 1.3 (stage 6, Task 11): a first-day typed room is now headed Type some Python.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { saveShot } from './support/shots.ts'
import { beatCardFight, beatTheMoth, hidePython, press, problems } from './support/play.ts'

/** The projects that play the whole first day without Python: a laptop with the keyboard and a phone with taps. */
const FIRST_DAY_PROJECTS = ['desktop', 'phone']

// Returns the senior dev's lesson note on the page, by its exact name, so the Rubber Duck's gift note beside it in the first typed room never matches too.
function devNote(page: Page): Locator {
  return page.getByRole('complementary', { name: 'Note from the senior dev', exact: true })
}

// Checks the page has no sideways scroll.
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

// Checks two drawn boxes do not overlap.
async function expectApart(a: Locator, b: Locator): Promise<void> {
  const x = (await a.boundingBox())!
  const y = (await b.boundingBox())!
  const apart = x.x + x.width <= y.x || y.x + y.width <= x.x || x.y + x.height <= y.y || y.y + y.height <= x.y
  expect(apart).toBe(true)
}

// Checks axe finds nothing on the page.
async function expectAxeClean(page: Page): Promise<void> {
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
}

// Checks the first map's note fits and passes axe, and Got it puts it away.
test('the first tutorial map shows the senior dev note and it fits', async ({ page }) => {
  await page.goto('/tests/e2e/map.html?tutorial')
  await expect(devNote(page)).toBeVisible()
  await expectNoSidewaysScroll(page)
  await expectAxeClean(page)
  await saveShot(page, 'tutorial-map-note')
  await devNote(page).getByRole('button', { name: 'Got it' }).click()
  await expect(devNote(page)).toHaveCount(0)
})

// Checks the moth fight's note sits apart from the hand and passes axe in both themes.
test('the moth fight note never overlaps the hand and passes axe in both themes', async ({ page }) => {
  await page.goto('/tests/e2e/fight.html')
  await expect(devNote(page)).toContainText('Play a card')
  await expectApart(devNote(page), page.getByRole('group', { name: 'Your hand' }))
  await expectNoSidewaysScroll(page)
  await expectAxeClean(page)
  await saveShot(page, 'tutorial-fight-note')
  await page.goto('/tests/e2e/fight.html?theme=afterHours')
  await expect(devNote(page)).toBeVisible()
  await expectAxeClean(page)
})

// Checks the first typed room's note sits apart from Run code and passes axe.
test('the first typed room note never overlaps Run code', async ({ page }) => {
  await page.goto('/tests/e2e/typed.html')
  await expect(devNote(page)).toContainText('int()')
  await expectApart(devNote(page), page.getByRole('button', { name: 'Run code' }))
  await expectNoSidewaysScroll(page)
  await expectAxeClean(page)
  await saveShot(page, 'tutorial-typed-note')
})

test.describe('a typed room with Python hidden', () => {
  // axe goes onto the real game page as a script, which the site's Content Security Policy would block, so these checks turn it off as the accessibility spec does.
  test.use({ bypassCSP: true })

  // Checks the typed room in a browser that can't run Python at 360 px and text size 1.5: the pass button is the one accent, sits apart from Run code, nothing scrolls sideways, and axe passes on paper, after hours and high contrast.
  test('Pass on this room fits at 360 px and text 1.5 and passes axe in every look', async ({ page }) => {
    await hidePython(page)
    await page.setViewportSize({ width: 360, height: 800 })
    for (const look of ['', '&theme=afterHours', '&contrast=high']) {
      await page.goto(`/?tutorial&room=tut-t1&scale=1.5${look}`)
      const pass = page.getByRole('button', { name: 'Pass on this room' })
      await expect(pass).toBeVisible()
      await expect(pass).toHaveAttribute('data-variant', 'accent')
      await expect(page.locator('[data-variant="accent"]')).toHaveCount(1)
      await expectApart(pass, page.getByRole('button', { name: 'Run code' }))
      await expectNoSidewaysScroll(page)
      await expectAxeClean(page)
    }
    await saveShot(page, 'typed-pass-360')
  })
})

// Plays the whole first day in a browser that can't run Python: the title says rooms can be passed, both card fights are won, every typed room is passed, and the run end says no concepts were proved, with no console problems and no Pyodide request.
test('the first day finishes with Python hidden by passing its typed rooms', async ({ page }) => {
  test.skip(!FIRST_DAY_PROJECTS.includes(test.info().project.name), 'The laptop and the phone cover both ways of pressing.')
  test.setTimeout(180_000)
  const found = problems(page)
  const pyodide: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/pyodide/')) pyodide.push(request.url())
  })
  await hidePython(page)
  await page.goto('/')
  await expect(page.getByText('You can still play: typed rooms can be passed, for no reward.', { exact: false })).toBeVisible()
  await press(page, page.getByRole('button', { name: 'Start your first day' }))
  const map = page.getByRole('heading', { level: 1, name: 'The floor map' })

  // Enters the next room on the map.
  async function nextRoom(): Promise<void> {
    await expect(map).toBeVisible()
    await press(page, page.locator('.room[data-state="next"]'))
  }

  // Passes the typed room on screen and waits to leave it.
  async function passRoom(heading: string): Promise<void> {
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    await expect(page.locator('[data-variant="accent"]')).toHaveCount(1)
    await press(page, page.getByRole('button', { name: 'Pass on this room' }))
  }

  // Leaves a won fight's report and takes the first card on offer.
  async function takeReward(): Promise<void> {
    await press(page, page.getByRole('button', { name: 'Continue' }))
    await expect(page.getByRole('heading', { level: 1, name: 'Pick a card' })).toBeVisible()
    await press(page, page.getByRole('group', { name: 'Cards on offer' }).getByRole('button').first())
    await press(page, page.getByRole('button', { name: 'Add to deck' }))
  }

  await nextRoom()
  await beatTheMoth(page)
  await takeReward()
  await nextRoom()
  await passRoom('Type some Python')
  await saveShot(page, 'first-day-passed-map')
  await nextRoom()
  await beatCardFight(page, 'beetle')
  await takeReward()
  await nextRoom()
  await passRoom('Type some Python')
  await nextRoom()
  await passRoom('Type some Python')
  await nextRoom()
  await expect(page.getByRole('heading', { level: 1, name: 'Rest' })).toBeVisible()
  await press(page, page.getByRole('button', { name: /^Rest/ }))
  await nextRoom()
  await passRoom('Logic Bomb')

  await expect(page.getByRole('heading', { level: 1, name: 'Run won' })).toBeVisible()
  await expect(page.getByText("You passed a typed room, so this first day didn't prove any concepts. Card fights still count.", { exact: true })).toBeVisible()
  await expect(page.getByText('Your bank now holds 10 Bug Bounty.', { exact: true })).toBeVisible()
  await expectNoSidewaysScroll(page)
  await saveShot(page, 'first-day-passed-end')
  expect(pyodide).toEqual([])
  expect(found).toEqual([])
})
