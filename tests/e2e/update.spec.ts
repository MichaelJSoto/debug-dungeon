/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks a page left open across a deploy: the arena's file is gone, the site says a newer version is out, the note offers Reload, and after the reload Continue run goes back to the same fight.
 * Decision: The deploy is played by the browser's own routing: version.json answers with a newer version and the Phaser file is refused, the way a replaced file fails after a real deploy. Routing stops before Reload, so the reloaded page is the real one. Desktop only, because the routing and not the screen size is what is under test.
 */
import { expect, test } from '@playwright/test'
import { press, problems } from './support/play.ts'

// Checks the new version note shows when the arena fails after a deploy, and the run carries over the reload.
test('a page left open across a deploy offers Reload and keeps the run', async ({ page }) => {
  test.setTimeout(120_000)
  await page.route('**/version.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"version":"9.9.9+new"}' }))
  await page.route('**/assets/*phaser*', (route) => route.abort())
  await page.goto('/')
  await press(page, page.getByRole('button', { name: 'Start your first day' }))
  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await press(page, page.locator('.room[data-state="next"]'))
  await expect(page.getByText('A new version of Debug Dungeon is out. Reload to play it, and your run picks up where you left off.').first()).toBeVisible()
  const reload = page.getByRole('button', { name: 'Reload' })
  await expect(reload).toHaveAttribute('data-variant', 'accent')
  await expect(page.locator('main [data-variant="accent"]')).toHaveCount(1)
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  const found = problems(page)
  await press(page, reload)
  await expect(page.getByRole('button', { name: 'Continue run' })).toBeVisible()
  await press(page, page.getByRole('button', { name: 'Continue run' }))
  await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible()
  expect(found).toEqual([])
})
