/*
 * Programmer: Michael Soto
 * Date: 2026-12-17
 * Version: 1.1
 * Intent: Saves a named screenshot of the page for the review of each build step, with any code editor on the page loaded and measured the way a player sees it.
 * Decision: Files go to test-results/screens with the device project in the name (desktop-title.png, phone-title.png), and CI uploads that folder after every run, so each step's screens can be looked at without a browser of your own. A full-page shot never scrolls, and CodeMirror only measures lines it can see, so an editor below the fold was drawn with guessed line heights and its numbers crowded together; a shot of a page with an editor now waits for CodeMirror, brings it into view once so it measures, and goes back to where the test had the page, so the shot no longer depends on when the editor loaded.
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// Waits for the code editor on a page that has one and brings it into view once, so CodeMirror measures its lines, then puts the page back where it was.
async function settleEditor(page: Page): Promise<void> {
  if ((await page.locator('.editor-box').count()) === 0) return
  const editor = page.locator('.cm-editor')
  await expect(editor).toBeVisible()
  const at = await page.evaluate(() => [window.scrollX, window.scrollY])
  await editor.scrollIntoViewIfNeeded()
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await page.evaluate(([x, y]) => window.scrollTo(x, y), at)
}

// Writes test-results/screens/<project>-<name>.png for the page as it is now, with any code editor settled first.
export async function saveShot(page: Page, name: string): Promise<void> {
  const project = test.info().project.name
  await settleEditor(page)
  await page.screenshot({ path: `test-results/screens/${project}-${name}.png`, fullPage: true })
}
