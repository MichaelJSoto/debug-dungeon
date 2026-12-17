/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: Runs axe on every screen of the game (title, settings, map, the fight plain and with the Linter, typed, report, reward, shop, rest, run end, and The Repo empty, with tiers proved and with a run saved) in the paper, after hours and high contrast looks, at laptop, tablet and phone sizes.
 * Decision: axe is added to the page as a script, which the site's Content Security Policy would block, so this file alone turns the policy off for its pages; the policy itself stays covered by the runner, typed and play specs. The tablet runs too: held upright it is narrow enough for the phone's fight layout but wide enough for the laptop's button layout, a mix neither other size shows.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { LOOKS, SCREENS, openScreen } from './support/screens.ts'

test.use({ bypassCSP: true })

for (const screen of SCREENS) {
  // Checks this screen in each look has no axe violations.
  test(`axe finds nothing on the ${screen.name} screen in every look`, async ({ page }) => {
    test.setTimeout(90_000)
    for (const look of LOOKS) {
      await openScreen(page, screen, look.query)
      const ids = (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${look.name}: ${v.id}`)
      expect(ids).toEqual([])
    }
  })
}
