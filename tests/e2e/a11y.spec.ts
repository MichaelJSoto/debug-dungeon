/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.5
 * Intent: Runs axe on every screen of the game (title, settings, map, the fight plain and with the Linter, floor 3's Ogre fight with plates, typed, the Memory Leak's typed round, report, reward, shop, rest, run end, and The Repo empty, with tiers proved, with all seven proved and with a run saved) in the paper, after hours and high contrast looks, at laptop, tablet and phone sizes.
 * Decision: axe is added to the page as a script, which the site's Content Security Policy would block, so this file alone turns the policy off for its pages; the policy itself stays covered by the runner, typed and play specs. The tablet runs too: held upright it is narrow enough for the phone's fight layout but wide enough for the laptop's button layout, a mix neither other size shows. Version 1.3 (stage 5, Task 7): floor 3's Ogre fight with plates, its Memory Leak typed round and The Repo with tier 7 proved join the screen list, so axe checks the plate pile and the tier 7 card in all three looks. Version 1.4 (stage 5, Task 10): the screen list holds the shop with a full desk of Rubber Ducks; the shop's own entry shows the duck row with Buy, and the typed spec checks the Duck's note itself after a real failed run. Version 1.5 (stage 6, Task 5): the screen list holds a Beginner typed round with the senior dev's walkthrough open, and the walkthrough is also checked where it is tallest, at 360 px with text size 1.5, on its first step and on its last (with what the code prints), in every look.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { LOOKS, SCREENS, openScreen } from './support/screens.ts'
import { openWalkthroughLastStep } from './support/walkthrough.ts'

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

// Checks the walkthrough at 360 px and text size 1.5, on its first step and its last, has no axe violations in any look.
test('axe finds nothing on the walkthrough at 360 px and text size 1.5 in every look', async ({ page }) => {
  test.setTimeout(90_000)
  const walkthrough = SCREENS.find((s) => s.name === 'typed-walkthrough')!
  await page.setViewportSize({ width: 360, height: 640 })
  const ids: string[] = []
  for (const look of LOOKS) {
    await openScreen(page, walkthrough, look.query === '' ? 'scale=1.5' : `${look.query}&scale=1.5`)
    ids.push(...(await new AxeBuilder({ page }).analyze()).violations.map((v) => `${look.name}, first step: ${v.id}`))
    await openWalkthroughLastStep(page)
    ids.push(...(await new AxeBuilder({ page }).analyze()).violations.map((v) => `${look.name}, last step: ${v.id}`))
  }
  expect(ids).toEqual([])
})
