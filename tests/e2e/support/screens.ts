/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: The list of every game screen the browser checks visit, and how to open each one in a chosen look, shared by the accessibility and screen-size specs.
 * Decision: Screens the game reaches from a run open on the real game page through the test-only address parameters; the report, reward, run end and The Repo open on the between rooms page, which builds them from the same game flow. Each opener waits for the screen's own heading (and the arena canvas for a fight, and a heading only the loaded screen has for a lazy one like The Repo, whose loading stand-in shares its title), so a check never runs on a half-drawn page. The fight opens twice, plain and with the Linter perk, so the checks cover the bug header as most players see it and at its tallest, with two moves. The Repo opens in its three states: nothing proved, some proved with a perk owned, and with a run saved so Buy is off.
 */
import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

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
  { name: 'map', path: '/?seed=e2e-screens', heading: 'The floor map' },
  { name: 'fight', path: '/?seed=e2e-screens&room=start', heading: null },
  { name: 'fight-linter', path: '/?seed=e2e-screens&room=start&perks=linter', heading: null },
  { name: 'typed', path: '/?seed=e2e-screens&room=boss', heading: 'Logic Bomb' },
  { name: 'report', path: '/tests/e2e/between.html?screen=report', heading: null },
  { name: 'reward', path: '/tests/e2e/between.html?screen=reward', heading: 'Pick a card' },
  { name: 'shop', path: '/?seed=e2e-screens&room=r1b', heading: 'Shop' },
  { name: 'rest', path: '/?seed=e2e-screens&room=r3a', heading: 'Rest' },
  { name: 'run-end', path: '/tests/e2e/between.html?screen=runEnd', heading: 'Run over' },
  { name: 'repo-empty', path: '/tests/e2e/between.html?screen=repo', heading: 'The Repo', ready: 'Perks' },
  { name: 'repo-proved', path: '/tests/e2e/between.html?screen=repo&proved=1,2,3,4&bank=75&perks=warmCache', heading: 'The Repo', ready: 'Perks' },
  { name: 'repo-run-saved', path: '/tests/e2e/between.html?screen=repo&from=report&proved=1,2,3&bank=75', heading: 'The Repo', ready: 'Perks' },
]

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
  if (screen.name.startsWith('fight')) await expect(page.locator('.arena canvas')).toHaveCount(1)
  if (screen.ready !== undefined) await expect(page.getByRole('heading', { level: 2, name: screen.ready })).toBeVisible()
}

// Checks the page has no sideways scroll.
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}
