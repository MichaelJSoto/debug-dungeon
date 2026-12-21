/*
 * Programmer: Michael Soto
 * Date: 2026-12-17
 * Version: 1.4
 * Intent: Checks the floor map screen: its heading, which rooms can be entered, how each room is named, the boss room's icon on each floor, moving between rooms with the arrow keys, entering a room, and the deck list.
 * Decision: Runs start through the real game flow with a fixed seed, so the map is a real floor; the arena is faked because entering a fight here only needs the fight screen's heading. Version 1.3 (stage 5, Task 8): floor 3's map is headed "Floor 3 map" and its boss room draws the Memory Leak, not the Hydra or the bomb. Version 1.4 (stage 6, Task 11): the deck list's style rules are read from the style sheets, since jsdom lays nothing out: the list takes the map's full width and a phone sizes each card to half a row.
 */
import { readFileSync } from 'node:fs'
import { cleanup, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { BUGS } from '../../src/core/bugs.ts'
import type { BugId } from '../../src/core/bugs.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import { memoryStorage } from './support/memoryStorage.ts'

// Starts a shuffled run with a fixed seed, standing on the map before the first room.
function newRun(seed = 'map-ui'): GameState {
  const state = initialGame(structuredClone(DEFAULT_SAVE), false)
  return gameReducer(state, { type: 'startRun', seed, difficulty: 'student' })
}

// Stands the player on the map just after winning the start fight, so both rooms of the first row can be entered.
function afterStart(): GameState {
  const state = newRun()
  return { ...state, roomId: 'start', visited: ['start'] }
}

// Renders the app with a fake arena.
function renderMap(state: GameState): void {
  // Stands in for the Phaser arena.
  const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })
  render(<App storage={memoryStorage()} initial={state} arena={arena} />)
}

// Returns the room buttons on the map.
function rooms(): HTMLElement[] {
  return within(screen.getByRole('group', { name: 'Rooms' })).getAllByRole('button')
}

// Checks only the start room can be entered at the start of a run.
test('only reachable rooms are enabled', () => {
  renderMap(newRun())
  const enabled = rooms().filter((b) => !(b as HTMLButtonElement).disabled)
  expect(enabled).toHaveLength(1)
  expect(enabled[0]).toHaveAccessibleName('Fight room, next')
  expect(rooms()).toHaveLength(8)
  expect(enabled[0]).toHaveAttribute('data-variant', 'accent')
})

// Checks every room button says its kind in words, the mystery room is unknown until visited, and a visited room says done.
test('each room button names its kind in words', () => {
  const state = afterStart()
  renderMap(state)
  expect(rooms().filter((b) => b.hasAttribute('aria-label'))).toEqual([])
  expect(screen.getByRole('button', { name: 'Fight room, done' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Boss room' })).toBeDisabled()
  for (const kind of state.floor!.rooms.filter((r) => r.id !== 'start' && r.id !== 'boss').map((r) => r.kind)) {
    const word = { fight: 'Fight', elite: 'Elite', shop: 'Shop', rest: 'Rest', mystery: 'Mystery', boss: 'Boss', typed: 'Note' }[kind]
    expect(screen.getAllByRole('button', { name: new RegExp(`^${word} room`) }).length).toBeGreaterThan(0)
  }
  expect(screen.getByRole('button', { name: /^Mystery room/ })).toHaveTextContent('?')
})

// Checks the arrow keys move focus between the two rooms ahead, and the focused room is the accent.
test('arrow right moves focus to the other reachable room', async () => {
  const state = afterStart()
  renderMap(state)
  const user = userEvent.setup()
  const ahead = state.floor!.rooms.find((r) => r.id === 'start')!.next
  const [first, second] = ahead.map((id) => document.querySelector<HTMLButtonElement>(`[data-room="${id}"]`)!)
  expect(first).not.toBeDisabled()
  expect(second).not.toBeDisabled()
  first.focus()
  await user.keyboard('{ArrowRight}')
  expect(second).toHaveFocus()
  expect(second).toHaveAttribute('data-variant', 'accent')
  expect(first).not.toHaveAttribute('data-variant', 'accent')
  await user.keyboard('{ArrowLeft}')
  expect(first).toHaveFocus()
  expect(document.querySelectorAll('[data-variant="accent"]')).toHaveLength(1)
})

// Checks pressing the start room opens the fight screen on that room's bug.
test('entering a fight room shows the fight screen', async () => {
  const state = newRun()
  renderMap(state)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Fight room, next' }))
  const bug = state.floor!.rooms.find((r) => r.id === 'start')!.bugId as BugId
  expect(await screen.findByRole('heading', { level: 1, name: BUGS[bug].name })).toBeInTheDocument()
})

// Checks the deck button opens a list of all 10 starter cards and closes again.
test('the deck button lists 10 cards for a new run', async () => {
  renderMap(newRun())
  const user = userEvent.setup()
  const deckButton = screen.getByRole('button', { name: 'Deck, 10 cards' })
  expect(deckButton).toHaveAttribute('aria-expanded', 'false')
  await user.click(deckButton)
  expect(deckButton).toHaveAttribute('aria-expanded', 'true')
  const list = screen.getByRole('list', { name: 'Your deck' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(10)
  await user.click(deckButton)
  expect(screen.queryByRole('list', { name: 'Your deck' })).toBeNull()
})

// Checks the top bar shows HP and Bug Bounty in words, under a heading that names floor 1 in a shuffled run.
test('the top bar shows HP and Bug Bounty', () => {
  renderMap(newRun())
  expect(screen.getByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeInTheDocument()
  expect(screen.getByText('HP 40 of 40', { exact: true })).toBeInTheDocument()
  expect(screen.getByText('Bug Bounty 0', { exact: true })).toBeInTheDocument()
})

// Checks the tutorial map keeps its heading and shows its seven rooms as a single path with the first fight open.
test('the tutorial map is one path with the first fight open', () => {
  const state = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startTutorial' })
  renderMap(state)
  expect(screen.getByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
  expect(rooms()).toHaveLength(7)
  expect(screen.getByRole('button', { name: 'Fight room, next' })).toBeEnabled()
  expect(screen.getAllByRole('button', { name: /^Note room/ })).toHaveLength(3)
})

// Returns the drawing of the boss room's icon on a map.
function bossIcon(): string | null {
  return document.querySelector('[data-kind="boss"] .room-icon path')!.getAttribute('d')
}

// Checks floor 2's boss room draws its own boss, the Hydra, rather than floor 1's bomb, so the icon never promises the wrong fight.
test('the boss room icon on floor 2 is not the bomb from floor 1', () => {
  renderMap(newRun())
  const bomb = bossIcon()
  cleanup()
  const down = gameReducer({ ...newRun(), screen: 'betweenFloors' }, { type: 'descend' })
  renderMap(down)
  expect(screen.getByRole('heading', { level: 1, name: 'Floor 2 map' })).toBeInTheDocument()
  expect(bossIcon()).not.toBe(bomb)
})

// Checks floor 3's map names its floor and its boss room draws the Memory Leak's drip, not floor 2's Hydra or floor 1's bomb.
test('floor 3 has its own heading and its own boss icon', () => {
  renderMap(newRun())
  const bomb = bossIcon()
  cleanup()
  const two = gameReducer({ ...newRun(), screen: 'betweenFloors' }, { type: 'descend' })
  renderMap(two)
  const hydra = bossIcon()
  cleanup()
  const three = gameReducer({ ...two, screen: 'betweenFloors' }, { type: 'descend' })
  renderMap(three)
  expect(screen.getByRole('heading', { level: 1, name: 'Floor 3 map' })).toBeInTheDocument()
  expect(bossIcon()).not.toBe(bomb)
  expect(bossIcon()).not.toBe(hydra)
})

// Checks the deck list takes the map's full width and, on a phone, sizes each list item to half a row with its card filling it, as the reward grid sizes its cards, so no card shrinks to a sliver with its words broken letter by letter.
test('the deck list takes the full width and its cards fill half a row on a phone', () => {
  const map = readFileSync('src/screens/map/map.css', 'utf8')
  expect(map).toMatch(/\n\.deck-list \{[^}]*align-self:\s*stretch;/)
  const components = readFileSync('src/ui/components.css', 'utf8')
  expect(components).toMatch(/\.card-grid > li \{[^}]*width:\s*calc\(50% - 0\.3rem\);/)
  expect(components).toMatch(/\.card-grid > li > \.card \{[^}]*width:\s*100%;/)
})
