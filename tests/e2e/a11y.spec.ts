/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Runs axe on every screen of the game (title, settings, map, fight, typed, report, reward, shop, rest and run end) in the paper, after hours and high contrast looks, at laptop and phone sizes.
 * Decision: axe is added to the page as a script, which the site's Content Security Policy would block, so this file alone turns the policy off for its pages; the policy itself stays covered by the runner, typed and play specs. The tablet is skipped here because its layout is the laptop's at a narrower width, which the screen-size spec already covers.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { LOOKS, SCREENS, openScreen } from './support/screens.ts'

test.use({ bypassCSP: true })

for (const screen of SCREENS) {
  // Checks this screen in each look has no axe violations.
  test(`axe finds nothing on the ${screen.name} screen in every look`, async ({ page }, info) => {
    test.skip(info.project.name === 'tablet', 'The tablet shares the laptop layout')
    test.setTimeout(90_000)
    for (const look of LOOKS) {
      await openScreen(page, screen, look.query)
      const ids = (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${look.name}: ${v.id}`)
      expect(ids).toEqual([])
    }
  })
}
