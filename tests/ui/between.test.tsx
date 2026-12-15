/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Checks the screens between rooms: the bug report, the card reward, the shop, rest and the end of a run.
 * Decision: Each screen is reached through the real game flow from a fixed-seed run, with only the numbers a test is about (Bug Bounty, HP, deck size) set by hand, so the screens are checked against the same state a player would bring.
 */
import { render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { BUG_REPORTS } from '../../src/content/bugReports.ts'
import { rewardOffers } from '../../src/core/rewards.ts'
import { createRng } from '../../src/core/rng.ts'
import { bankOnEnd } from '../../src/core/run.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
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
  await user.click(offers[1])
  expect(offers[1]).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: 'Add to deck' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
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

// Checks every card in an upgrade list says what it does now and what it will do, in the reward and the shop, even when the player is short.
test.each([
  ['the reward', () => onReward(), 'Upgrade a card instead'],
  ['the shop', () => onShop(50), 'Upgrade a card (30)'],
  ['the shop with too little Bug Bounty', () => onShop(10), 'Upgrade a card (30)'],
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
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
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
  await user.click(screen.getByRole('button', { name: 'Remove a card (25)' }))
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
  const restButton = screen.getByRole('button', { name: 'Rest (heal 12 HP)' })
  expect(restButton).toHaveAttribute('data-variant', 'accent')
  await user.click(restButton)
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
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
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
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
