/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 2.0
 * Intent: The list of every game screen the browser checks visit, and how to open each one in a chosen look, shared by the accessibility and screen-size specs.
 * Decision: Screens the game reaches from a run open on the real game page through the test-only address parameters; the report, reward, run end and The Repo open on the between rooms page, which builds them from the same game flow. Each opener waits for the screen's own heading (and the arena canvas for a fight, and a heading only the loaded screen has for a lazy one like The Repo, whose loading stand-in shares its title), so a check never runs on a half-drawn page. Floor 2's map, its typed elite (Scope Creep, in f2-r3b for this seed) and the Hydra open through ?floor=2, which takes the seeded run down the stairs the way the game does, so floor 2 gets the same checks and screenshots as floor 1 without playing floor 1 first. The fight opens twice, plain and with the Linter perk, so the checks cover the bug header as most players see it and at its tallest, with two moves. The Repo opens in its three states: nothing proved, some proved with a perk owned, and with a run saved so Buy is off. Version 1.5 (stage 5, Task 7): floor 3 gets the same checks before a run can reach it: an Ogre fight with two plates already on the player, so the plate pile is drawn and measured, and a Memory Leak typed round, both on the between rooms page; and The Repo opens with all seven tiers proved, so the tier 7 card's three examples are checked at every size and look. Version 1.6 (stage 5, Task 8): a run can now reach floor 3, so its real map opens through ?floor=3 the way floor 2's does, and the Memory Leak's room also opens with two misses, so its risen water line and its words get the same checks and screenshots. Version 1.7 (stage 5, Task 10): the shop also opens with three Rubber Ducks on the desk, so the row that says the desk is full gets the same checks and screenshots as the one with Buy. Version 1.8 (stage 5): every screen past the title loads in the background behind a stand-in with the same heading, so a heading alone let the report, reward, shop and rest checks and screenshots run on the loading line; each opener now also waits for the stand-in to be gone. Version 1.9 (stage 6, Task 5): the Hydra's first head on a Beginner run past the first day opens with the senior dev's Lists walkthrough, on the between rooms page so every look and every visit starts the same (the game page would read the save, which remembers the walkthrough after the first visit); the opener waits for the walkthrough's own heading. Version 2.0 (stage 6, laptop check): it also waits for the walkthrough's first step to finish fading in, so no check measures half-drawn text.
 */
import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { expectStepDrawn } from './walkthrough.ts'

/** A look to check a screen in: paper, after hours or high contrast, at a text size. */
export interface Look {
  name: string
  query: string
}

/** The three looks the accessibility checks cover. */
export const LOOKS: Look[] = [
  { name: 'paper', query: '' },
  { name: 'after-hours', query: 'theme=afterHours' },
  { name: 'high-contrast', query: 'contrast=high' },
]

/** One screen: its name, its address before any look, and the heading that says it is open. */
export interface GameScreen {
  name: string
  path: string
  heading: string | null
  /** A level 2 heading that shows only once the screen itself has loaded, for a screen that loads lazily. */
  ready?: string
}

/** Every screen of the game, in the order a player meets them. */
export const SCREENS: GameScreen[] = [
  { name: 'title', path: '/?', heading: 'Debug Dungeon' },
  { name: 'settings', path: '/?', heading: 'Settings' },
  { name: 'map', path: '/?seed=e2e-screens', heading: 'Floor 1 map' },
  { name: 'fight', path: '/?seed=e2e-screens&room=start', heading: null },
  { name: 'fight-linter', path: '/?seed=e2e-screens&room=start&perks=linter', heading: null },
  { name: 'typed', path: '/?seed=e2e-screens&room=boss', heading: 'Logic Bomb' },
  { name: 'map-floor-2', path: '/?seed=e2e-screens&floor=2', heading: 'Floor 2 map' },
  { name: 'typed-floor-2', path: '/?seed=e2e-screens&floor=2&room=f2-r3b', heading: 'Scope Creep' },
  { name: 'typed-hydra', path: '/?seed=e2e-screens&floor=2&room=f2-boss', heading: 'Spaghetti Code Hydra' },
  { name: 'typed-walkthrough', path: '/tests/e2e/between.html?screen=typed&bug=spaghettiHydra&difficulty=beginner&proved=1,2,3', heading: 'Spaghetti Code Hydra', ready: 'Walkthrough: Lists' },
  { name: 'fight-floor-3', path: '/tests/e2e/between.html?screen=fight&bug=stackOverflowOgre&plates=2', heading: 'Stack Overflow Ogre' },
  { name: 'map-floor-3', path: '/?seed=e2e-screens&floor=3', heading: 'Floor 3 map' },
  { name: 'typed-memory-leak', path: '/tests/e2e/between.html?screen=typed&bug=memoryLeak', heading: 'Memory Leak' },
  { name: 'typed-memory-leak-risen', path: '/tests/e2e/between.html?screen=typed&bug=memoryLeak&misses=2', heading: 'Memory Leak' },
  { name: 'report', path: '/tests/e2e/between.html?screen=report', heading: null },
  { name: 'reward', path: '/tests/e2e/between.html?screen=reward', heading: 'Pick a card' },
  { name: 'shop', path: '/?seed=e2e-screens&room=r1b', heading: 'Shop' },
  { name: 'shop-desk-full', path: '/tests/e2e/between.html?screen=shop&ducks=3', heading: 'Shop' },
  { name: 'rest', path: '/?seed=e2e-screens&room=r3a', heading: 'Rest' },
  { name: 'run-end', path: '/tests/e2e/between.html?screen=runEnd', heading: 'Run over' },
  { name: 'repo-empty', path: '/tests/e2e/between.html?screen=repo', heading: 'The Repo', ready: 'Perks' },
  { name: 'repo-proved', path: '/tests/e2e/between.html?screen=repo&proved=1,2,3,4&bank=75&perks=warmCache', heading: 'The Repo', ready: 'Perks' },
  { name: 'repo-all-proved', path: '/tests/e2e/between.html?screen=repo&proved=1,2,3,4,5,6,7&bank=75', heading: 'The Repo', ready: 'Perks' },
  { name: 'repo-run-saved', path: '/tests/e2e/between.html?screen=repo&from=report&proved=1,2,3&bank=75', heading: 'The Repo', ready: 'Perks' },
]

// Waits until the screen itself has replaced its stand-in, which can share its heading: aria-busy is only ever on a stand-in, true while the screen loads and false once the load has failed, so any left means there is no screen to check.
export async function expectScreenLoaded(page: Page): Promise<void> {
  await expect(page.locator('[aria-busy]')).toHaveCount(0)
}

// Opens a screen in a look (the look's query is added to the address) and waits until it is drawn.
export async function openScreen(page: Page, screen: GameScreen, look = ''): Promise<void> {
  const join = screen.path.endsWith('?') ? '' : '&'
  const query = look === '' ? screen.path.replace(/\?$/, '') : `${screen.path}${join}${look}`
  await page.goto(query === '' ? '/' : query)
  if (screen.name === 'settings') {
    await page.getByRole('button', { name: 'Settings' }).click()
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    return
  }
  const h1 = page.getByRole('heading', { level: 1 })
  await expect(h1).toBeVisible()
  if (screen.heading !== null) await expect(h1).toContainText(screen.heading)
  await expectScreenLoaded(page)
  if (screen.name.startsWith('fight')) await expect(page.locator('.arena canvas')).toHaveCount(1)
  if (screen.ready !== undefined) await expect(page.getByRole('heading', { level: 2, name: screen.ready })).toBeVisible()
  if (screen.name === 'typed-walkthrough') await expectStepDrawn(page)
}

// Checks the page has no sideways scroll.
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}
