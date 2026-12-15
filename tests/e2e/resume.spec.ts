/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks a run survives a reload and a closed tab: after the first fight, the title offers Continue run and it returns to the same bug report.
 * Decision: Runs on laptop, tablet and phone, because phones are where a tab is most often closed or reloaded by the browser itself; the second page shares the first page's storage the way a reopened tab does.
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { beatTheMoth, press, problems } from './support/play.ts'
import { saveShot } from './support/shots.ts'

// Starts the first day and beats the moth, stopping on the bug report.
async function toFirstReport(page: Page): Promise<void> {
  await page.goto('/')
  await press(page, page.getByRole('button', { name: 'Start your first day' }))
  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await press(page, page.locator('.room[data-state="next"]'))
  await beatTheMoth(page)
}

// Presses Continue run on the title and checks the bug report is back.
async function continueToReport(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: 'Continue run' })
  await expect(button).toBeVisible()
  await expect(button).toHaveAttribute('data-variant', 'accent')
  await press(page, button)
  await expect(page.getByRole('heading', { level: 2, name: 'What it did' })).toBeVisible()
}

// Checks a reload after the first fight comes back to the bug report.
test('a reload keeps the run', async ({ page }) => {
  test.setTimeout(120_000)
  const found = problems(page)
  await toFirstReport(page)
  await page.reload()
  await saveShot(page, 'resume-title')
  await continueToReport(page)
  expect(found).toEqual([])
})

// Checks closing the tab and opening the game again comes back to the bug report.
test('a closed tab keeps the run', async ({ page, context }) => {
  test.setTimeout(120_000)
  await toFirstReport(page)
  await page.close()
  const again = await context.newPage()
  await again.goto('/')
  await continueToReport(again)
})
