/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.13
 * Intent: Checks the screens between rooms: the bug report, the card reward, the shop, rest, the walk down between floors and the end of a run, whose New run starts with the owned perks and whose bank line says Warm cache's starting Bug Bounty isn't banked. The rest and walk down heal lines keep their HP pair joined so a wrap can't split it.
 * Decision: Each screen is reached through the real game flow from a fixed-seed run, with only the numbers a test is about (Bug Bounty, HP, deck size) set by hand, so the screens are checked against the same state a player would bring. Version 1.7 (stage 5, Task 8): the walk down after the Hydra has its own floor 3 note, heading, lede and "Go down to floor 3", and lands on "Floor 3 map"; a passed Hydra says it was passed; a run won at the Memory Leak names it and banks 30% for three floors. Version 1.8 (stage 6, Task 1): New run from the run end starts with the rules marker in the run log. Version 1.9 (stage 6, Task 11): picking an offered card with the upgrade list open closes the list, so Add to deck sits under the offers; picking an upgrade keeps it open. Version 1.10 (stage 6, Task 11): the first day's boss report names Basics, Decisions and Loops, a shuffled run's report only its room's, and the concept link says how to prove a tier not yet proved or names its card once proved. Version 1.11 (stage 6, Task 11): the upgrade list has a visible heading, the shop's deck changes name their price in words and say what they need when short, and a duck the player can't afford looks off. Version 1.12 (stage 6, Task 11 fix round 1): the concept link reads See the Loops card, yours when this run ends for a tier this run has proved and the save hasn't banked, the first day's Logic Bomb report included, alongside its other two wordings. Version 1.13 (stage 7): only the picked reward card says Picked, and the rest button says only Rest.
 */
import { readFileSync } from 'node:fs'
import { cleanup, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { BUG_REPORTS } from '../../src/content/bugReports.ts'
import { SENIOR_DEV_NOTES } from '../../src/content/seniorDevNotes.ts'
import { PERK_WORDS } from '../../src/content/perkWords.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { TIER_NAMES } from '../../src/screens/between/words.ts'
import { rewardOffers } from '../../src/core/rewards.ts'
import { createRng } from '../../src/core/rng.ts'
import { bankOnEnd } from '../../src/core/run.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { RULES_VERSION } from '../../src/game/actions.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import { memoryStorage } from './support/memoryStorage.ts'

/** Text matchers skip the live region, which repeats lines for screen readers. */
const NOT_SHOWN = '.visually-hidden, script, style'

// Starts a fixed-seed run on the map.
function newRun(difficulty: 'beginner' | 'student' = 'student'): GameState {
  return gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'between-ui', difficulty })
}

// Stands the player on the bug report after the start fight, with the given report.
function onReport(report: Partial<NonNullable<GameState['report']>> = {}): GameState {
  const s = gameReducer(newRun(), { type: 'enterRoom', roomId: 'start' })
  const bugId = s.floor!.rooms.find((r) => r.id === 'start')!.bugId!
  return { ...s, screen: 'report', fight: null, report: { bugId, bounty: 10, provedTiers: [], bonuses: [], ...report } }
}

// Moves on from the report to the card reward.
function onReward(): GameState {
  return gameReducer(onReport(), { type: 'continue' })
}

// Stands the player in the floor's shop with the given Bug Bounty.
function onShop(bounty: number): GameState {
  const s = newRun()
  const room = s.floor!.rooms.find((r) => r.kind === 'shop')!
  return { ...s, screen: 'shop', roomId: room.id, visited: ['start', room.id], offers: rewardOffers(createRng('shop'), room.id), run: { ...s.run!, bounty } }
}

// Stands the player at the floor's rest stop with the given HP.
function onRest(hp: number): GameState {
  const s = newRun()
  const room = s.floor!.rooms.find((r) => r.kind === 'rest')!
  return { ...s, screen: 'rest', roomId: room.id, visited: ['start', room.id], run: { ...s.run!, hp } }
}

// Ends a run lost with the given Bug Bounty, the way the flow does when HP reaches 0.
function onRunEnd(bounty: number, opts: { saveFailed?: boolean } = {}): GameState {
  const s = newRun()
  const run = { ...s.run!, bounty, hp: 0 }
  const banked = bankOnEnd(run)
  return { ...s, screen: 'runEnd', run, outcome: 'lost', banked, saveFailed: opts.saveFailed ?? false, save: { ...s.save, bankedBounty: banked } }
}

// Stands the player on the between floors screen after the floor 1 boss, with the given HP.
function onBetweenFloors(hp: number): GameState {
  const s = newRun()
  const visited = ['start', 'r1a', 'r2a', 'r3a', 'boss']
  return { ...s, screen: 'betweenFloors', roomId: 'boss', visited, run: { ...s.run!, hp, bounty: 80, floorsCleared: 1 } }
}

// Stands the player on the between floors screen after the Hydra, with the given HP, through the real flow: floor 1 and floor 2 bosses beaten, or the Hydra passed.
function onBetweenFloors2(hp: number, hydra: 'beaten' | 'passed' = 'beaten'): GameState {
  let s = newRun()
  s = gameReducer({ ...s, roomId: 'r3a', visited: ['start', 'r1a', 'r2a', 'r3a'] }, { type: 'enterRoom', roomId: 'boss' })
  s = gameReducer(passRoom(s), { type: 'continue' })
  s = gameReducer(s, { type: 'descend' })
  const parent = s.floor!.rooms.find((r) => r.next.includes('f2-boss'))!
  s = gameReducer({ ...s, roomId: parent.id, visited: ['f2-start', parent.id] }, { type: 'enterRoom', roomId: 'f2-boss' })
  s = hydra === 'beaten' ? gameReducer(passRoom(s), { type: 'continue' }) : gameReducer(s, { type: 'passRoom' })
  return { ...s, run: { ...s.run!, hp } }
}

// Passes every challenge of the typed room the player is in, the way the runner reports a pass.
function passRoom(state: GameState): GameState {
  let s = gameReducer(state, { type: 'typedStart', nowMs: 0 })
  while (s.screen === 'typed') {
    const c = PYTHON_CHALLENGES[s.typed!.challengeIds[s.typed!.index]]
    const result = {
      status: 'passed' as const,
      tests: c.valueTests.map((_, i) => ({ label: `test ${i + 1}`, passed: true, expected: 'ok', got: 'ok' })),
      behavior: c.behaviorChecks.map((b) => ({ kind: b.kind, passed: true })),
      stdout: '',
    }
    s = gameReducer(s, { type: 'typedResult', result, nowMs: 1000 })
  }
  return s
}

// Renders the app on the given state with a fake arena.
function renderAt(state: GameState): void {
  // Stands in for the Phaser arena.
  const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })
  render(<App storage={memoryStorage()} initial={state} arena={arena} />)
}

// Checks the report shows what the bug did, its fix as code and its concept.
test("the report shows the bug's one-line fix as code", () => {
  const state = onReport()
  renderAt(state)
  const report = BUG_REPORTS[state.report!.bugId]
  expect(screen.getByRole('heading', { level: 2, name: 'The fix' })).toBeInTheDocument()
  const fix = screen.getByText(report.fix, { selector: 'code' })
  expect(fix.closest('pre')).not.toBeNull()
  expect(screen.getByText(report.whatItDid)).toBeInTheDocument()
  expect(screen.getByText(report.concept)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Continue' })).toHaveAttribute('data-variant', 'accent')
})

// Checks the report lists each paid bonus in words and names the concepts proved.
test('the report lists bonuses in words', () => {
  renderAt(onReport({ bounty: 35, bonuses: ['noHints', 'firstTry', 'fast'], provedTiers: [2, 3] }))
  expect(screen.getByText('Bug Bounty earned: 35', { ignore: NOT_SHOWN })).toBeInTheDocument()
  const bonuses = screen.getByRole('list', { name: 'Bonuses' })
  expect(within(bonuses).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['+5 no hints', '+5 first try', '+5 speed bonus'])
  expect(screen.getByText('Concepts proved: Decisions and Loops', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks Add to deck only shows once a card is picked, and adding it returns to the map with one more card.
test('Add to deck appears only after a card is picked', async () => {
  const state = onReward()
  renderAt(state)
  const user = userEvent.setup()
  expect(screen.getByRole('heading', { level: 1, name: 'Pick a card' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Add to deck' })).toBeNull()
  expect(document.querySelectorAll('[data-variant="accent"]')).toHaveLength(0)
  const offers = within(screen.getByRole('group', { name: 'Cards on offer' })).getAllByRole('button')
  expect(offers).toHaveLength(3)
  expect(screen.queryByText('Picked')).toBeNull()
  await user.click(offers[1])
  expect(offers[1]).toHaveAttribute('aria-pressed', 'true')
  expect(within(offers[1]).getByText('Picked')).toBeInTheDocument()
  expect(screen.getAllByText('Picked')).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Add to deck' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Deck, 11 cards' })).toBeInTheDocument()
})

// Checks a free upgrade can be picked from the reward in place of a card.
test('upgrading a card from the reward marks it upgraded', async () => {
  renderAt(onReward())
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Upgrade a card instead' }))
  const choices = within(screen.getByRole('group', { name: 'Cards you can upgrade' })).getAllByRole('button')
  await user.click(choices[0])
  await user.click(screen.getByRole('button', { name: 'Upgrade card' }))
  await user.click(await screen.findByRole('button', { name: 'Deck, 10 cards' }))
  expect(within(screen.getByRole('list', { name: 'Your deck' })).getByText(/upgraded/)).toBeInTheDocument()
})

// Checks that picking an offered card with the upgrade list open closes the list, so Add to deck sits right under the offers instead of below the whole upgrade grid; picking an upgrade keeps the list open, so Upgrade card sits right under it.
test('picking an offer closes the upgrade list so Add to deck sits under the offers', async () => {
  renderAt(onReward())
  const user = userEvent.setup()
  const toggle = screen.getByRole('button', { name: 'Upgrade a card instead' })
  await user.click(toggle)
  const upgrade = within(screen.getByRole('group', { name: 'Cards you can upgrade' })).getAllByRole('button')[0]
  await user.click(upgrade)
  expect(screen.getByRole('group', { name: 'Cards you can upgrade' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Upgrade card' })).toBeInTheDocument()
  const offer = within(screen.getByRole('group', { name: 'Cards on offer' })).getAllByRole('button')[0]
  await user.click(offer)
  expect(offer).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByRole('group', { name: 'Cards you can upgrade' })).toBeNull()
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getByRole('button', { name: 'Add to deck' })).toBeInTheDocument()
  expect(offer).toHaveFocus()
})

// Checks every card in an upgrade list says what it does now and what it will do, in the reward and the shop, even when the player is short.
test.each([
  ['the reward', () => onReward(), 'Upgrade a card instead'],
  ['the shop', () => onShop(50), 'Upgrade a card, 30 Bug Bounty'],
  ['the shop with too little Bug Bounty', () => onShop(10), 'Upgrade a card Needs 30 Bug Bounty'],
])('%s says what each upgrade does before it is picked', async (_where, state, open) => {
  renderAt(state())
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: open }))
  const choices = within(screen.getByRole('group', { name: 'Cards you can upgrade' }))
  expect(choices.getAllByRole('button', { name: /Deals 3 damage\. After upgrade: Deals 4 damage\./ }).length).toBeGreaterThan(0)
  expect(choices.getByRole('button', { name: /Runs the next card 3 times\. After upgrade: Runs the next card 4 times\./ })).toBeInTheDocument()
  expect(choices.getByRole('button', { name: /Blocks 1 hit, then runs the next card\. After upgrade: Blocks 2 hits, then runs the next card\./ })).toBeInTheDocument()
})

// Checks Skip goes back to the map and leaves the deck as it was.
test('Skip returns to the map with the deck unchanged', async () => {
  renderAt(onReward())
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Skip' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Deck, 10 cards' })).toBeInTheDocument()
})

// Checks a card the player can't afford stays in view, says what it needs, and is disabled.
test("a shop card the player can't afford says Needs 20 Bug Bounty and is disabled", async () => {
  renderAt(onShop(10))
  const user = userEvent.setup()
  const forSale = within(screen.getByRole('group', { name: 'Cards for sale' })).getAllByRole('button')
  expect(forSale).toHaveLength(3)
  for (const card of forSale) {
    expect(card).toHaveTextContent('Needs 20 Bug Bounty')
    expect(card).toHaveAttribute('aria-disabled', 'true')
  }
  await user.click(forSale[0])
  expect(within(screen.getByRole('group', { name: 'Cards for sale' })).getAllByRole('button')).toHaveLength(3)
  expect(screen.getByText('Bug Bounty 10', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks buying a card takes 20 Bug Bounty, adds it to the deck and takes it off the shelf.
test('buying lowers Bug Bounty by 20 and adds the card', async () => {
  renderAt(onShop(50))
  const user = userEvent.setup()
  const forSale = within(screen.getByRole('group', { name: 'Cards for sale' })).getAllByRole('button')
  expect(forSale[0]).toHaveTextContent('Buy for 20 Bug Bounty')
  await user.click(forSale[0])
  expect(screen.getByText('Bug Bounty 30', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(within(screen.getByRole('group', { name: 'Cards for sale' })).getAllByRole('button')).toHaveLength(2)
  await user.click(screen.getByRole('button', { name: 'Leave' }))
  expect(await screen.findByRole('button', { name: 'Deck, 11 cards' })).toBeInTheDocument()
})

// Checks removing a card costs 25, and the shop refuses in words to remove the last card.
test('removing a card costs 25 and the last card is refused in words', async () => {
  const state = onShop(100)
  renderAt({ ...state, run: { ...state.run!, deck: state.run!.deck.slice(0, 2) } })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Remove a card, 25 Bug Bounty' }))
  const deck = within(screen.getByRole('group', { name: 'Cards you can remove' })).getAllByRole('button')
  expect(deck).toHaveLength(2)
  await user.click(deck[0])
  expect(screen.getByText('Bug Bounty 75', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Cards you can remove' })).toBeNull()
  expect(screen.getByText("You can't remove your last card. Every program needs at least one line.")).toBeInTheDocument()
})

// Checks rest at full HP says so and makes Continue the thing to press.
test("rest at full HP says you're already at full health", () => {
  renderAt(onRest(40))
  expect(screen.getByText("You're already at full health.")).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Continue' })).toHaveAttribute('data-variant', 'accent')
  expect(screen.queryByRole('button', { name: /^Rest/ })).toBeNull()
})

// Checks rest at 20 of 40 offers a 12 HP heal, shows 32 after, and heals when pressed.
test('rest at 20 of 40 says it heals 12 and shows 32 after', async () => {
  renderAt(onRest(20))
  const user = userEvent.setup()
  expect(screen.getByText('HP 20 of 40', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.getByText("Resting heals 12 HP, so you'll have 32 of 40.")).toBeInTheDocument()
  const restButton = screen.getByRole('button', { name: 'Rest' })
  expect(restButton).toHaveAttribute('data-variant', 'accent')
  await user.click(restButton)
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeInTheDocument()
  expect(screen.getByText('HP 32 of 40', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks a lost run says so kindly, with the amount banked and the percent in words.
test('a lost run shows the banked amount and the percent in words', () => {
  renderAt(onRunEnd(40))
  expect(screen.getByRole('heading', { level: 1, name: 'Run over' })).toBeInTheDocument()
  expect(screen.getByText('A bug got you this time.')).toBeInTheDocument()
  expect(screen.getByText('You banked 10 Bug Bounty: 25% on Student.', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'New run' })).toHaveAttribute('data-variant', 'accent')
})

// Checks a run end with a failed save still shows the save note, and New run starts a fresh run on the map.
test('run end with a failed save shows the note and New run still works', async () => {
  renderAt(onRunEnd(40, { saveFailed: true }))
  const user = userEvent.setup()
  expect(screen.getByText('Your progress may not be kept on this browser.', { exact: false, ignore: NOT_SHOWN })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'New run' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeInTheDocument()
  expect(screen.getByText('HP 40 of 40', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.getByText('Bug Bounty 0', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks a won run names the defused boss and Title goes back to the title screen.
test('a won run names the boss and Title goes back to the title', async () => {
  const lost = onRunEnd(60)
  renderAt({ ...lost, outcome: 'won', run: { ...lost.run!, hp: 20, floorsCleared: 1, provedTiers: [2, 3] } })
  const user = userEvent.setup()
  expect(screen.getByRole('heading', { level: 1, name: 'Run won' })).toBeInTheDocument()
  expect(screen.getByText('The Logic Bomb is defused.')).toBeInTheDocument()
  expect(screen.getByText('Concepts proved this run: Decisions and Loops', { ignore: NOT_SHOWN })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Title' }))
  expect(await screen.findByRole('button', { name: 'Start your first day' })).toBeInTheDocument()
})

// Checks the between floors screen shows the senior dev's note in full, the heal in words, and one accent button that goes down.
test('the between floors screen shows the note, the heal and one accent button', async () => {
  renderAt(onBetweenFloors(10))
  const user = userEvent.setup()
  expect(screen.getByRole('heading', { level: 1, name: 'Floor 1 cleared' })).toBeInTheDocument()
  const note = screen.getByRole('complementary', { name: 'Note from the senior dev' })
  for (const line of SENIOR_DEV_NOTES['between-floors'].lines) expect(within(note).getByText(line)).toBeInTheDocument()
  expect(within(note).queryByRole('button')).toBeNull()
  expect(screen.getByText('HP 10 of 40', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.getByText("The walk down heals 30% of your max HP: 12 HP, so you'll start floor 2 with 22 of 40.", { ignore: NOT_SHOWN })).toBeInTheDocument()
  const accents = document.querySelectorAll('[data-variant="accent"]')
  expect(accents).toHaveLength(1)
  expect(screen.getAllByRole('button')).toHaveLength(1)
  const down = screen.getByRole('button', { name: 'Go down to floor 2' })
  expect(accents[0]).toBe(down)
  await user.click(down)
  const heading = await screen.findByRole('heading', { level: 1, name: 'Floor 2 map' })
  expect(heading).toHaveFocus()
  expect(screen.getByText('HP 22 of 40', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Fight room, next' })).toBeInTheDocument()
})

// Checks the between floors screen at full HP says the walk down heals nothing and still goes down.
test('the between floors screen at full HP says so', async () => {
  renderAt(onBetweenFloors(40))
  const user = userEvent.setup()
  expect(screen.getByText("You're at full health, so you'll start floor 2 with 40 of 40.", { ignore: NOT_SHOWN })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Go down to floor 2' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 2 map' })).toBeInTheDocument()
})

// Checks the walk down's heal line joins its HP pair with non-breaking spaces, so a wrap can't leave "22" on one row and "of 40" on the next.
test('the between floors heal line keeps its HP pair together', () => {
  renderAt(onBetweenFloors(10))
  const heal = screen.getByText("The walk down heals 30% of your max HP: 12 HP, so you'll start floor 2 with 22 of 40.", { ignore: NOT_SHOWN })
  expect(heal.textContent).toContain('22 of 40')
})

// Checks the rest heal line joins its HP pair with non-breaking spaces, the same as the walk down's.
test('the rest heal line keeps its HP pair together', () => {
  renderAt(onRest(20))
  expect(screen.getByText("Resting heals 12 HP, so you'll have 32 of 40.").textContent).toContain('32 of 40')
})

// Checks every concept tier a challenge proves has a name in the same style, so no report ever says Tier 4.
test('every tier a challenge proves has a plain name', () => {
  const tiers = new Set(Object.values(PYTHON_CHALLENGES).map((c) => c.tier))
  for (const tier of tiers) expect(TIER_NAMES[tier], `tier ${tier}`).toMatch(/^[A-Z][a-z]+$/)
  expect([TIER_NAMES[4], TIER_NAMES[5], TIER_NAMES[6]]).toEqual(['Lists', 'Functions', 'Errors'])
})

// Checks the Hydra's report names the three floor 2 concepts in words.
test("the Hydra's report names lists, functions and errors", () => {
  renderAt(onReport({ bugId: 'spaghettiHydra', bounty: 45, provedTiers: [4, 5, 6] }))
  expect(screen.getByRole('heading', { level: 1, name: 'Spaghetti Code Hydra' })).toBeInTheDocument()
  expect(screen.getByText('Concepts proved: Lists, Functions and Errors', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks a run won at the Hydra says the Hydra is untangled and banks the base plus 20% for two floors.
test('a run won at the Hydra names it and banks 20% for two floors', () => {
  const lost = onRunEnd(100)
  const run = { ...lost.run!, hp: 20, floor: 2 as const, floorsCleared: 2, provedTiers: [2, 3, 4, 5, 6] }
  const floor = { ...lost.floor!, bossId: 'f2-boss', rooms: [{ id: 'f2-boss', kind: 'boss' as const, bugId: 'spaghettiHydra' as const, next: [] }] }
  renderAt({ ...lost, outcome: 'won', run, floor, banked: 45 })
  expect(screen.getByText('The Spaghetti Code Hydra is untangled.')).toBeInTheDocument()
  expect(screen.getByText('You banked 45 Bug Bounty: 25% on Student, plus 20% for 2 floors cleared.', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.getByText('Concepts proved this run: Decisions, Loops, Lists, Functions and Errors', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks New run on the run end starts the next run with the perks the save owns.
test('New run from the run end starts with the owned perks', async () => {
  const ended = onRunEnd(40)
  renderAt({ ...ended, save: { ...ended.save, perks: ['extraRam', 'warmCache'] } })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'New run' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeInTheDocument()
  expect(screen.getByText('HP 45 of 45', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.getByText('Bug Bounty 15', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks New run on the run end starts the next run with today's rules marker, so its log records the rules it is played under.
test('New run from the run end starts with the rules marker', async () => {
  const storage = memoryStorage()
  // Stands in for the Phaser arena.
  const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })
  render(<App storage={storage} initial={onRunEnd(40)} arena={arena} />)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'New run' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeInTheDocument()
  expect(JSON.parse(storage.getItem('debug-dungeon:run:v1')!).actions[0]).toMatchObject({ type: 'startRun', rules: RULES_VERSION })
})

// Checks a run that started with Warm cache says in plain words that its starting Bug Bounty isn't in the bank, using the perk's own name.
test("a Warm cache run says its starting Bug Bounty isn't banked", () => {
  const lost = onRunEnd(0)
  const run = { ...lost.run!, perks: ['warmCache' as const], startBounty: 15, bounty: 23 }
  renderAt({ ...lost, run, banked: bankOnEnd(run) })
  const line = screen.getByText(/^You banked 2 Bug Bounty: 25% on Student\./, { ignore: NOT_SHOWN })
  expect(line).toHaveTextContent(`You banked 2 Bug Bounty: 25% on Student. The 15 Bug Bounty you started with from ${PERK_WORDS.warmCache.name} isn't banked.`)
  expect(line.textContent).not.toMatch(/\u2014/)
})

// Checks a run without Warm cache keeps the bank line as it was.
test('a run without Warm cache has no starting Bug Bounty line', () => {
  renderAt(onRunEnd(40))
  expect(screen.getByText('You banked 10 Bug Bounty: 25% on Student.', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.queryByText(/Warm cache/, { ignore: NOT_SHOWN })).toBeNull()
})

// Checks the walk down after the Hydra shows floor 3's own note in full, says floor 2 is cleared, and its one accent button goes down to the Floor 3 map.
test('the walk down after the Hydra shows the floor 3 note and goes down to floor 3', async () => {
  renderAt(onBetweenFloors2(10))
  const user = userEvent.setup()
  expect(screen.getByRole('heading', { level: 1, name: 'Floor 2 cleared' })).toBeInTheDocument()
  expect(screen.getByText(/The Spaghetti Code Hydra is untangled\./)).toBeInTheDocument()
  const note = screen.getByRole('complementary', { name: 'Note from the senior dev' })
  for (const line of SENIOR_DEV_NOTES['between-floor-3'].lines) expect(within(note).getByText(line)).toBeInTheDocument()
  for (const line of SENIOR_DEV_NOTES['between-floors'].lines) expect(within(note).queryByText(line)).toBeNull()
  expect(screen.getByText("The walk down heals 30% of your max HP: 12 HP, so you'll start floor 3 with 22 of 40.", { ignore: NOT_SHOWN })).toBeInTheDocument()
  const accents = document.querySelectorAll('[data-variant="accent"]')
  expect(accents).toHaveLength(1)
  const down = screen.getByRole('button', { name: 'Go down to floor 3' })
  expect(accents[0]).toBe(down)
  expect(screen.queryByRole('button', { name: 'Go down to floor 2' })).toBeNull()
  await user.click(down)
  const heading = await screen.findByRole('heading', { level: 1, name: 'Floor 3 map' })
  expect(heading).toHaveFocus()
  expect(screen.getByText('HP 22 of 40', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks a passed Hydra's walk down says floor 2 is done and the room was passed, never that the Hydra was untangled.
test('the walk down after a passed Hydra says it was passed', () => {
  renderAt(onBetweenFloors2(40, 'passed'))
  expect(screen.getByRole('heading', { level: 1, name: 'Floor 2 done' })).toBeInTheDocument()
  expect(screen.getByText(/You passed the Hydra's room, so floor 2 isn't counted as cleared\./)).toBeInTheDocument()
  expect(screen.queryByText(/untangled|Floor 2 cleared/)).not.toBeInTheDocument()
  expect(screen.getByText("You're at full health, so you'll start floor 3 with 40 of 40.", { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Go down to floor 3' })).toHaveAttribute('data-variant', 'accent')
})

// Checks a run won at the Memory Leak says the leak is plugged and banks the base plus 30% for three floors.
test('a run won at the Memory Leak names it and banks 30% for three floors', () => {
  const lost = onRunEnd(100)
  const run = { ...lost.run!, hp: 20, floor: 3 as const, floorsCleared: 3, provedTiers: [2, 3, 4, 5, 6, 7] }
  const floor = { ...lost.floor!, bossId: 'f3-boss', rooms: [{ id: 'f3-boss', kind: 'boss' as const, bugId: 'memoryLeak' as const, next: [] }] }
  renderAt({ ...lost, outcome: 'won', run, floor, banked: 55 })
  expect(screen.getByText('The Memory Leak is plugged.')).toBeInTheDocument()
  expect(screen.getByText('You banked 55 Bug Bounty: 25% on Student, plus 30% for 3 floors cleared.', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Stands the player on the first day's last bug report, the Logic Bomb's, as the first day leaves it.
function onFirstDayBossReport(): GameState {
  const s = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startTutorial' })
  return { ...s, roomId: 'boss', screen: 'report', report: { bugId: 'logicBomb', bounty: 30, provedTiers: [2, 3], bonuses: [] } }
}

// Checks the first day's Logic Bomb report names every concept the first day proves, Basics included, as the run end right after it does.
test("the first day's boss report counts Basics as the run end does", () => {
  renderAt(onFirstDayBossReport())
  expect(screen.getByText('Concepts proved: Basics, Decisions and Loops', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks a report in a shuffled run names only the room's own concepts.
test('a shuffled run report names only its room concepts', () => {
  renderAt(onReport({ provedTiers: [2, 3] }))
  expect(screen.getByText('Concepts proved: Decisions and Loops', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks the concept link names what it opens: how to prove a concept neither the run nor the save has proved, its card once the save has it, and the card the run end will add when this run has proved it but the save hasn't banked it yet.
test('the concept link says how to prove a concept, names its card, or says the card is yours when the run ends', () => {
  const state = onReport()
  const tier = BUG_REPORTS[state.report!.bugId].tier
  renderAt(state)
  expect(screen.getByRole('button', { name: `See how to prove ${TIER_NAMES[tier]}` })).toBeInTheDocument()
  cleanup()
  renderAt({ ...state, save: { ...state.save, provedTiers: [tier] } })
  expect(screen.getByRole('button', { name: `See the ${TIER_NAMES[tier]} card in The Repo` })).toBeInTheDocument()
  cleanup()
  renderAt({ ...state, run: { ...state.run!, provedTiers: [tier] }, report: { ...state.report!, provedTiers: [tier] } })
  expect(screen.getByRole('button', { name: `See the ${TIER_NAMES[tier]} card, yours when this run ends` })).toBeInTheDocument()
  expect(screen.getByText(`Concept proved: ${TIER_NAMES[tier]}`, { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks the first day's Logic Bomb report, which names its concept among those proved, never then offers to say how to prove it.
test("the first day's boss report says its concept's card is yours when the run ends", () => {
  renderAt(onFirstDayBossReport())
  const tier = BUG_REPORTS.logicBomb.tier
  expect(screen.getByRole('button', { name: `See the ${TIER_NAMES[tier]} card, yours when this run ends` })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^See how to prove / })).toBeNull()
})

// Checks the open upgrade list has a visible heading of its own, so its cards don't read as more offers.
test('the upgrade list has a visible heading', async () => {
  const user = userEvent.setup()
  renderAt(onReward())
  expect(screen.queryByRole('heading', { level: 2, name: 'Pick a card to upgrade' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Upgrade a card instead' }))
  const heading = screen.getByRole('heading', { level: 2, name: 'Pick a card to upgrade' })
  expect(heading.nextElementSibling).toBe(screen.getByRole('group', { name: 'Cards you can upgrade' }))
})

// Checks the shop's deck changes say their price in words, and with too little Bug Bounty say what they need before a press, the way Buy a duck does.
test('the shop names its prices and says what is short before a press', () => {
  renderAt(onShop(10))
  expect(screen.getByRole('button', { name: 'Upgrade a card Needs 30 Bug Bounty' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Remove a card Needs 25 Bug Bounty' })).toBeInTheDocument()
  cleanup()
  renderAt(onShop(50))
  expect(screen.getByRole('button', { name: 'Upgrade a card, 30 Bug Bounty' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Remove a card, 25 Bug Bounty' })).toBeInTheDocument()
})

// Checks a duck the player can't afford looks off, dashed and soft, like the shop's cards that are short.
test('a duck the player cannot afford looks off', () => {
  renderAt(onShop(10))
  const buy = screen.getByRole('button', { name: /^Buy a duck/ })
  expect(buy).toHaveAttribute('aria-disabled', 'true')
  expect(buy).toHaveClass('shop-off')
  const css = readFileSync('src/screens/between/between.css', 'utf8')
  expect(css).toMatch(/\n\.shop-off \{[^}]*border-style: dashed;[^}]*color: var\(--ink-soft\);/)
})
