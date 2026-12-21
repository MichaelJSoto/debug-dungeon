/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.7
 * Intent: Checks every screen on laptop, tablet and phone sizes: a screenshot of each in both themes, no sideways scroll at the device's own size or at 360 by 640, no clipped button at text size 1.5, and on touch devices the code keys and Run code still usable with the on-screen keyboard open, and Run code clear of the code keys with the editor focused on the Logic Bomb at the device's size and at 360 px with text size 1.5. A shot of the editor below the fold must show each line number beside its line, the Hydra's 15 check dots must wrap into even rows, and a short bank's full hint reason must sit on its own row under the hint.
 * Decision: The on-screen keyboard is stood in for by shrinking the window to 360 by 360, which is about what a phone leaves above its keyboard. A button counts as clipped when its content is wider or taller than its box, which is what a reader at the largest text size would see cut off. The Run code check runs where the phone's floor 2 tap once went to the code keys row: the Logic Bomb's typed page with the editor focused, unscrolled, so a Run code that sits even partly under the row fails here. Version 1.3 (stage 5, Task 7): the screen list now holds floor 3's Ogre fight with plates, its Memory Leak typed round and The Repo with tier 7 proved, so each gets the size checks and screenshots here. Version 1.4 (stage 5, Task 10): the screen list holds the shop with a full desk of Rubber Ducks; the shop's own entry shows the duck row with Buy, and the typed spec checks the Duck's note itself after a real failed run. Version 1.5 (stage 5, Task 11): on touch devices a stand-in on-screen keyboard (tests/e2e/support/keyboard.ts) shrinks the visual viewport the way Safari's does, and Run code must rise with the code keys and stay wholly above them, at the device's size and at 360 by 640 with text size 1.5; the typed screen loads lazily, so the check waits for the real editor first. Version 1.6 (stage 5, Task 11 fix): the check makes sure the stand-in keyboard went in as soon as each page opens, so a refused stand-in fails at once with a clear message instead of a measurement that times out. Version 1.7 (stage 6, Task 5): the senior dev's walkthrough on a Beginner typed round is shot at 360, 768 and 1280 px wide, plain and at text size 1.5, with no sideways scroll. At 360 px and text size 1.5, where the panel is tallest, one scroll brings Next and Got it into view together, Tab reaches both before the code editor, and Escape then Tab goes on from the editor to Run code; on a touch screen Run code shows on the round's first view, since its row sticks above the code keys however tall the panel above it is.
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { expectRunCodeClear } from './support/play.ts'
import { expectRunCodeRisesWithKeyboard, expectStandInKeyboard, fakeKeyboard } from './support/keyboard.ts'
import { SCREENS, expectNoSidewaysScroll, openScreen } from './support/screens.ts'
import { saveShot } from './support/shots.ts'
import { tabStopsBeforeEditor, walkthroughPanel } from './support/walkthrough.ts'

// Lists every button on the page whose content does not fit its box.
async function clippedButtons(page: Page): Promise<string[]> {
  return page.locator('main button').evaluateAll((els) =>
    els
      .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
      .map((el) => (el.textContent ?? '').trim().slice(0, 40)),
  )
}

for (const screen of SCREENS) {
  // Checks this screen at the device's size in both themes, at 360 by 640, and at text size 1.5.
  test(`the ${screen.name} screen fits at every size`, async ({ page }) => {
    test.setTimeout(90_000)
    await openScreen(page, screen)
    await expectNoSidewaysScroll(page)
    await saveShot(page, `screen-${screen.name}`)
    await openScreen(page, screen, 'theme=afterHours')
    await expectNoSidewaysScroll(page)
    await saveShot(page, `screen-${screen.name}-after-hours`)

    await page.setViewportSize({ width: 360, height: 640 })
    await openScreen(page, screen)
    await expectNoSidewaysScroll(page)

    await openScreen(page, screen, 'scale=1.5')
    await expectNoSidewaysScroll(page)
    expect(await clippedButtons(page)).toEqual([])
    await saveShot(page, `screen-${screen.name}-large-text`)
  })
}

// Checks that with the on-screen keyboard open, the code keys show and Run code can be reached without the keys covering it.
test('the code keys and Run code stay usable with the on-screen keyboard open', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'The code keys show only for a finger')
  const typed = SCREENS.find((s) => s.name === 'typed')!
  await openScreen(page, typed)
  await page.setViewportSize({ width: 360, height: 360 })
  await page.getByRole('textbox', { name: 'Your Python' }).focus()
  const keys = page.getByRole('group', { name: 'Code keys' })
  await expect(keys).toBeInViewport()
  const run = page.getByRole('button', { name: 'Run code' })
  await run.scrollIntoViewIfNeeded()
  await expect(run).toBeInViewport()
  const a = (await run.boundingBox())!
  const b = (await keys.boundingBox())!
  expect(a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)
  await expectNoSidewaysScroll(page)
  await saveShot(page, 'screen-typed-keyboard-open')
})

// Checks that when an on-screen keyboard opens on the Logic Bomb, Run code rises with the code keys and stays wholly above them, at the device's size and at 360 by 640 with text size 1.5.
test('Run code rises with the code keys when the keyboard opens', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'The code keys show only for a finger')
  const typed = SCREENS.find((s) => s.name === 'typed')!
  await fakeKeyboard(page)
  for (const [size, look] of [[null, ''], [{ width: 360, height: 640 }, 'scale=1.5']] as const) {
    if (size !== null) await page.setViewportSize(size)
    await openScreen(page, typed, look)
    await expectStandInKeyboard(page)
    await expect(page.locator('.cm-editor')).toBeVisible()
    await expectRunCodeRisesWithKeyboard(page)
  }
})

// Checks that a full-page shot of the Logic Bomb at 360 by 640 with text size 1.5, where the editor starts below the fold and its first line wraps, shows each line number level with its own line and no two numbers overlapping, as a player scrolling down sees them.
test('a shot of the editor at the largest text shows each line number beside its own line', async ({ page }) => {
  const typed = SCREENS.find((s) => s.name === 'typed')!
  await page.setViewportSize({ width: 360, height: 640 })
  await openScreen(page, typed, 'scale=1.5')
  await saveShot(page, 'screen-typed-line-numbers')
  const wrong = await page.locator('.cm-editor').evaluate((editor) => {
    const numbers = [...editor.querySelectorAll<HTMLElement>('.cm-lineNumbers .cm-gutterElement')].filter((el) => el.style.visibility !== 'hidden')
    const lines = [...editor.querySelectorAll('.cm-content .cm-line')]
    const found: string[] = []
    numbers.forEach((number, i) => {
      const box = number.getBoundingClientRect()
      const line = lines[i]?.getBoundingClientRect()
      if (line === undefined || Math.abs(box.top - line.top) > 2) found.push(`line ${number.textContent} is not level with its line`)
      const next = numbers[i + 1]?.getBoundingClientRect()
      if (next !== undefined && next.top < box.bottom - 1) found.push(`line ${number.textContent} overlaps the next number`)
    })
    return found
  })
  expect(wrong).toEqual([])
})

// Checks the Hydra's 15 check dots, wherever they wrap (360 and 412 px wide, plain and at text size 1.5), split into rows that differ by at most one dot, where they once went 14 and then 1 alone on a phone.
test("the Hydra's check dots wrap into even rows", async ({ page }) => {
  const hydra = SCREENS.find((s) => s.name === 'typed-hydra')!
  const seen: string[] = []
  for (const width of [360, 412]) {
    for (const look of ['', 'scale=1.5']) {
      await page.setViewportSize({ width, height: 800 })
      await openScreen(page, hydra, look)
      const rows = await page.locator('.check-mark').evaluateAll((dots) => {
        const tops = new Map<number, number>()
        for (const dot of dots) {
          const top = Math.round(dot.getBoundingClientRect().top)
          tops.set(top, (tops.get(top) ?? 0) + 1)
        }
        return [...tops.values()]
      })
      if (Math.max(...rows) - Math.min(...rows) > 1) seen.push(`${width} px ${look || 'plain'}: ${rows.join(' + ')}`)
    }
  }
  expect(seen).toEqual([])
})

// Checks that when the player is short of Bug Bounty, the full hint's reason (Needs 10 Bug Bounty) sits on a row of its own under the hint's name, at the device's size and at 360 px with text size 1.5, where it once ran on as one phrase.
test("the full hint's reason sits on its own row under the hint", async ({ page }) => {
  const hydra = SCREENS.find((s) => s.name === 'typed-hydra')!
  const seen: string[] = []
  for (const [size, look] of [[null, ''], [{ width: 360, height: 640 }, 'scale=1.5']] as const) {
    if (size !== null) await page.setViewportSize(size)
    await openScreen(page, hydra, look)
    const full = page.getByRole('button', { name: /^Full hint/ })
    await expect(full).toContainText('Needs 10 Bug Bounty')
    const gap = await full.evaluate((button) => {
      const range = document.createRange()
      range.selectNodeContents(button)
      range.setEndBefore(button.querySelector('.hint-needs')!)
      const nameBottom = Math.max(...[...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.bottom))
      return button.querySelector('.hint-needs')!.getBoundingClientRect().top - nameBottom
    })
    if (gap < -1) seen.push(`${look || 'device size'}: the reason starts ${Math.round(-gap)} px up inside the name's row`)
  }
  expect(seen).toEqual([])
})

// Checks that with the editor focused on the Logic Bomb, Run code sits wholly above the code keys row and takes a tap at its center and bottom edge, at the device's size and at 360 by 640 with text size 1.5.
test('Run code stays clear of the code keys with the editor focused', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'The code keys show only for a finger')
  const typed = SCREENS.find((s) => s.name === 'typed')!
  for (const [size, look] of [[null, ''], [{ width: 360, height: 640 }, 'scale=1.5']] as const) {
    if (size !== null) await page.setViewportSize(size)
    await openScreen(page, typed, look)
    await expect(page.locator('.cm-editor')).toBeVisible()
    await page.getByRole('textbox', { name: 'Your Python' }).focus()
    await expect(page.getByRole('group', { name: 'Code keys' })).toBeInViewport()
    await expectRunCodeClear(page)
  }
  await saveShot(page, 'screen-typed-keys-large-text')
})

// Shoots the walkthrough at 360, 768 and 1280 px wide, plain and at text size 1.5, each with no sideways scroll.
test('the walkthrough is shot at 360, 768 and 1280 px wide', async ({ page }) => {
  test.setTimeout(90_000)
  const walkthrough = SCREENS.find((s) => s.name === 'typed-walkthrough')!
  for (const width of [360, 768, 1280]) {
    for (const [look, suffix] of [['', ''], ['scale=1.5', '-large-text']] as const) {
      await page.setViewportSize({ width, height: 800 })
      await openScreen(page, walkthrough, look)
      await expect(walkthroughPanel(page)).toBeVisible()
      await expectNoSidewaysScroll(page)
      await saveShot(page, `typed-walkthrough-${width}${suffix}`)
    }
  }
})

// Checks that at 360 px and text size 1.5 the walkthrough never stands between the player and Run code: one scroll shows Next and Got it together, Tab reaches both before the editor, Escape then Tab reaches Run code, and on a touch screen Run code shows on the first view.
test('at 360 px and text size 1.5 the walkthrough moves and Run code stay in reach', async ({ page }, info) => {
  const walkthrough = SCREENS.find((s) => s.name === 'typed-walkthrough')!
  await page.setViewportSize({ width: 360, height: 640 })
  await openScreen(page, walkthrough, 'scale=1.5')
  await expect(page.locator('.cm-editor')).toBeVisible()
  const run = page.getByRole('button', { name: 'Run code' })
  if (info.project.use.hasTouch === true) await expect(run).toBeInViewport()

  const panel = walkthroughPanel(page)
  const next = panel.getByRole('button', { name: 'Next', exact: true })
  const gotIt = panel.getByRole('button', { name: 'Got it', exact: true })
  await next.scrollIntoViewIfNeeded()
  await expect(next).toBeInViewport()
  await expect(gotIt).toBeInViewport()
  await saveShot(page, 'typed-walkthrough-moves-large-text')

  const stops = await tabStopsBeforeEditor(page)
  expect(stops).toContain('Next')
  expect(stops).toContain('Got it')
  expect(stops.indexOf('Got it')).toBeLessThan(stops.indexOf('Walk me through it'))
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  await expect(run).toBeFocused()
})
