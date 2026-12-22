/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Shared steps for the browser checks of the senior dev's walkthrough on a typed round: finding the panel, stepping it to its last step, and listing what Tab reaches before the code editor.
 * Decision: The accessibility, screen-size and typed specs all step the same panel, so the steps live here once. A walk to the last step presses Next until it is gone, so it never depends on how many steps a walkthrough has. The Tab walk starts from the top of the page and stops at the code editor, because the editor keeps Tab for indenting until Escape; what comes after it (Run code) is checked by pressing Escape and Tab, the way the editor's own tip tells a player to. Version 1.0 (stage 6, Task 5): first written, so the three specs that check the walkthrough panel share one way to find it, step it and walk Tab through it. Version 1.1 (stage 6, laptop check): each step fades in, and an axe check that ran mid-fade measured half-drawn text and reported poor contrast, so the walk to the last step, and opening the walkthrough's screen, now wait for the fade to end.
 */
import { expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

/** The most Tab presses a walk from the top of the page may take before it gives up. */
const MAX_TABS = 60

// Returns the walkthrough panel.
export function walkthroughPanel(page: Page): Locator {
  return page.getByRole('complementary', { name: 'Walkthrough', exact: true })
}

// Waits until the step showing has finished fading in.
export async function expectStepDrawn(page: Page): Promise<void> {
  await expect(walkthroughPanel(page).locator('.walkthrough-step')).toHaveCSS('opacity', '1')
}

// Presses Next in the walkthrough until its last step shows, where Next is gone and what the code prints is shown.
export async function openWalkthroughLastStep(page: Page): Promise<void> {
  const panel = walkthroughPanel(page)
  const next = panel.getByRole('button', { name: 'Next', exact: true })
  while ((await next.count()) > 0) await next.click()
  await expect(panel.getByRole('figure', { name: 'What it prints' })).toBeVisible()
  await expectStepDrawn(page)
}

// Presses Tab from the top of the page until focus reaches the code editor, and lists the name of each stop it passed on the way.
export async function tabStopsBeforeEditor(page: Page): Promise<string[]> {
  await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null
    active?.blur()
    window.scrollTo(0, 0)
  })
  const stops: string[] = []
  for (let i = 0; i < MAX_TABS; i++) {
    await page.keyboard.press('Tab')
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (el === null || el === document.body) return { name: '', editor: false }
      const name = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim()
      return { name, editor: el.closest('.editor-box') !== null }
    })
    if (at.editor) return stops
    stops.push(at.name)
  }
  throw new Error(`Tab never reached the code editor; it passed ${stops.join(', ')}`)
}
