/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks every screen on laptop, tablet and phone sizes: a screenshot of each in both themes, no sideways scroll at the device's own size or at 360 by 640, no clipped button at text size 1.5, and on touch devices the code keys and Run code still usable with the on-screen keyboard open.
 * Decision: The on-screen keyboard is stood in for by shrinking the window to 360 by 360, which is about what a phone leaves above its keyboard. A button counts as clipped when its content is wider or taller than its box, which is what a reader at the largest text size would see cut off.
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { SCREENS, expectNoSidewaysScroll, openScreen } from './support/screens.ts'
import { saveShot } from './support/shots.ts'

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
