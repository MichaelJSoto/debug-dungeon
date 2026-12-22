/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.2
 * Intent: Checks the tutorial run's senior dev notes on screen: the first map, the moth fight before and after a card is played, the beetle fight, the rest stop and the end of the tutorial.
 * Decision: Each screen is reached through the real tutorial flow, with only the room changed by hand where reaching it would take whole fights, so the notes are checked in the places a new player meets them. Version 1.2 (stage 6, Task 11): the moth's intent note is read from the note's text, since break is now drawn as code.
 */
import { render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { SENIOR_DEV_NOTES } from '../../src/content/seniorDevNotes.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import { memoryStorage } from './support/memoryStorage.ts'

// Starts the tutorial on its map.
function tutorial(): GameState {
  return gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startTutorial' })
}

// Walks the tutorial up to the given room, marking the rooms before it done, and enters it.
function enter(roomId: string): GameState {
  const s = tutorial()
  const ids = s.floor!.rooms.map((r) => r.id)
  const before = ids.slice(0, ids.indexOf(roomId))
  const at = before.length === 0 ? s : { ...s, roomId: before[before.length - 1], visited: before }
  return gameReducer(at, { type: 'enterRoom', roomId })
}

// Renders the app on the given state with a fake arena.
function renderAt(state: GameState): void {
  // Stands in for the Phaser arena.
  const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })
  render(<App storage={memoryStorage()} initial={state} arena={arena} />)
}

// Returns the senior dev's note on screen.
function note(): HTMLElement {
  return screen.getByRole('complementary', { name: 'Note from the senior dev' })
}

// Checks the first map shows the welcome note, signed, and Got it puts it away.
test('the first tutorial map shows the senior dev note and Got it puts it away', async () => {
  renderAt(tutorial())
  const user = userEvent.setup()
  expect(within(note()).getByText(SENIOR_DEV_NOTES['map-first'].lines[0])).toBeInTheDocument()
  expect(within(note()).getByText('Senior dev')).toBeInTheDocument()
  await user.click(within(note()).getByRole('button', { name: 'Got it' }))
  expect(screen.queryByRole('complementary', { name: 'Note from the senior dev' })).toBeNull()
})

// Checks the moth fight teaches playing a card first, then switches to reading the intent once one is played.
test('the moth fight shows the play-a-card note until the first card is played, then the intent note', async () => {
  renderAt(enter('tut-moth'))
  const user = userEvent.setup()
  expect(within(note()).getByText('Play a card')).toBeInTheDocument()
  const hand = screen.getByRole('group', { name: 'Your hand' })
  const playable = within(hand).getAllByRole('button').find((b) => b.getAttribute('data-playable') === 'true')!
  await user.click(playable)
  expect(within(note()).getByText("Read the bug's next move")).toBeInTheDocument()
  expect(note()).toHaveTextContent('Your break card gives that loop a way out.')
})

// Checks the beetle fight's note names the guard card.
test("the beetle fight's note names if x is not None", () => {
  renderAt(enter('tut-beetle'))
  expect(within(note()).getByText(/if x is not None/)).toBeInTheDocument()
})

// Checks the note sits before the arena and the hand and outside the hand's area, so it never covers them.
test('the note never covers the hand', () => {
  renderAt(enter('tut-moth'))
  const hand = screen.getByRole('group', { name: 'Your hand' })
  expect(note().compareDocumentPosition(hand) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(note().closest('.fight-hand')).toBeNull()
  expect(note().closest('.fight-bug')).not.toBeNull()
})

// Checks a typed tutorial room shows its note above the challenge and before Run code.
test('the first typed room shows the int() note above Run code', () => {
  renderAt(enter('tut-t1'))
  expect(within(note()).getByText(/int\(\)/)).toBeInTheDocument()
  const run = screen.getByRole('button', { name: 'Run code' })
  expect(note().compareDocumentPosition(run) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

// Checks the tutorial's rest stop explains the 30% heal.
test('the tutorial rest stop explains the 30% heal', () => {
  const s = enter('tut-rest')
  renderAt({ ...s, run: { ...s.run!, hp: 20 } })
  expect(within(note()).getByText('Resting heals 30% of your max HP, rounded down.')).toBeInTheDocument()
})

// Checks finishing the tutorial shows the senior dev's closing note and New run starts a real floor.
test('finishing the tutorial shows the run-end note and New run', async () => {
  const s = enter('tut-rest')
  renderAt({ ...s, screen: 'runEnd', outcome: 'won', banked: 0, run: { ...s.run!, floorsCleared: 1, provedTiers: [1, 2, 3] } })
  const user = userEvent.setup()
  expect(within(note()).getByText('First day done')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'New run' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeInTheDocument()
  expect(screen.queryByRole('complementary', { name: 'Note from the senior dev' })).toBeNull()
  expect(screen.getByText('Pick your next room. The lines show where each room leads.')).toBeInTheDocument()
})

// Checks a normal run shows no senior dev notes.
test('a normal run shows no senior dev notes', () => {
  renderAt(gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'tutorial-ui', difficulty: 'student' }))
  expect(screen.queryByRole('complementary', { name: 'Note from the senior dev' })).toBeNull()
})
