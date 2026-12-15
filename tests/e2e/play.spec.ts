/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: Plays the start of the first day end to end on laptop, tablet and phone sizes: start the tutorial, beat the moth with break and prints, read the bug report, pick a reward card, solve the first typed room in real Python and reach the map, with no console errors and no Content Security Policy problems on the way.
 * Decision: The laptop plays with the keyboard alone (focus and Enter, a key to skip each turn) and the tablet and phone play by tapping, so both ways a player moves through the game are covered on the real game page under the site's own Content Security Policy. The moves themselves live in support/play.ts so the Continue run test plays the same way.
 */
import { expect, test } from '@playwright/test'
import { saveShot } from './support/shots.ts'
import { BOOT_WAIT, beatTheMoth, press, problems } from './support/play.ts'


// Plays from the title to the map after the first typed room.
test('the first day plays from the title to the map with no errors', async ({ page }) => {
  test.setTimeout(180_000)
  const found = problems(page)
  await page.goto('/')
  await press(page, page.getByRole('button', { name: 'Start your first day' }))
  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await press(page, page.locator('.room[data-state="next"]'))
  await expect(page.locator('.arena canvas')).toHaveCount(1)
  await saveShot(page, 'play-moth')

  await beatTheMoth(page)
  await saveShot(page, 'play-report')
  await press(page, page.getByRole('button', { name: 'Continue' }))

  await expect(page.getByRole('heading', { level: 1, name: 'Pick a card' })).toBeVisible()
  await press(page, page.getByRole('group', { name: 'Cards on offer' }).getByRole('button').first())
  await press(page, page.getByRole('button', { name: 'Add to deck' }))
  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await press(page, page.locator('.room[data-state="next"]'))

  await expect(page.getByRole('heading', { level: 1, name: 'Note from the senior dev' })).toBeVisible()
  const editor = page.getByRole('textbox', { name: 'Your Python' })
  await editor.focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('def add_bonus(text):\n    return int(text) + 3')
  await press(page, page.getByRole('button', { name: 'Run code' }))
  await expect(page.getByRole('list', { name: 'Tests' }).getByText('Passed', { exact: true })).toHaveCount(3, BOOT_WAIT)
  await saveShot(page, 'play-typed-passed')
  await press(page, page.getByRole('button', { name: 'Continue' }))

  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await expect(page.locator('.room[data-state="done"]')).toHaveCount(2)
  expect(found).toEqual([])
})
