/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks a browser that can't run Python: the runner is never made, the title and the typed screen show the unsupported browser note, and Run code costs nothing.
 * Decision: The app is told the browser has no Python through its python prop, the same switch the page sets from browserSupport, so the test needs no fake browser.
 */
import { render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import App from '../../src/App.tsx'
import { UNSUPPORTED_NOTE } from '../../src/app/support.ts'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { startTypedFight } from '../../src/core/typedFight.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import type { PythonRunner } from '../../src/runner/pythonRunner.ts'
import { BOOTING_NOTE, FAILED_NOTE } from '../../src/screens/TypedScreen.tsx'
import { memoryStorage } from './support/memoryStorage.ts'

/** Text matchers skip the live region, which repeats notes for screen readers. */
const NOT_SHOWN = '.visually-hidden, script, style'

// A working arena that does nothing.
const quietArena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })

// Builds a game standing in the first tutorial typed room.
function typedRoom(): GameState {
  const state = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startTutorial' })
  const room = state.floor!.rooms.find((r) => r.id === 'tut-t1')!
  const typed = startTypedFight(room, { hp: state.run!.hp, maxHp: state.run!.maxHp }, 0)
  return { ...state, screen: 'typed', roomId: room.id, visited: [...state.visited, room.id], typed }
}

// Checks the title tells the player before a run that typed rounds won't work here.
test('the title shows the unsupported browser note', () => {
  render(<App storage={memoryStorage()} arena={quietArena} editor="plain" python={false} />)
  expect(screen.getByText(UNSUPPORTED_NOTE, { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks a supported browser shows no such note on the title.
test('a supported browser shows no unsupported note', () => {
  render(<App storage={memoryStorage()} arena={quietArena} editor="plain" python={true} />)
  expect(screen.queryByText(UNSUPPORTED_NOTE, { ignore: NOT_SHOWN })).not.toBeInTheDocument()
})

// Checks the typed screen shows the note instead of booting, never makes a runner, and Run code costs no HP.
test('the typed screen shows the unsupported note instead of booting and Run code costs nothing', async () => {
  const make = vi.fn((): PythonRunner => ({ ready: Promise.resolve(), run: () => new Promise(() => undefined), dispose: () => undefined }))
  const state = typedRoom()
  render(<App storage={memoryStorage()} initial={state} arena={quietArena} runner={make} editor="plain" python={false} />)
  expect(screen.getByText(UNSUPPORTED_NOTE, { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.queryByText(BOOTING_NOTE, { ignore: NOT_SHOWN })).not.toBeInTheDocument()
  expect(make).not.toHaveBeenCalled()
  const run = screen.getByRole('button', { name: 'Run code' })
  expect(run).toHaveAttribute('aria-disabled', 'true')
  await userEvent.setup().click(run)
  expect(screen.queryByText(FAILED_NOTE, { ignore: NOT_SHOWN })).not.toBeInTheDocument()
  expect(screen.getByText(`HP ${state.run!.hp} of ${state.run!.maxHp}`)).toBeInTheDocument()
})
