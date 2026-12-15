/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Saves a named screenshot of the page for the review of each build step.
 * Decision: Files go to test-results/screens with the device project in the name (desktop-title.png, phone-title.png), and CI uploads that folder after every run, so each step's screens can be looked at without a browser of your own.
 */
import { test } from '@playwright/test'
import type { Page } from '@playwright/test'

// Writes test-results/screens/<project>-<name>.png for the page as it is now.
export async function saveShot(page: Page, name: string): Promise<void> {
  const project = test.info().project.name
  await page.screenshot({ path: `test-results/screens/${project}-${name}.png`, fullPage: true })
}
