/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.2
 * Intent: Checks a browser that can't run Python: the runner is never made, the title and the typed screen show the unsupported browser note, Run code costs nothing, Pass on this room takes the accent and clears the room, a runner that failed to load keeps Try again with no pass, the tutorial's run end says a passed first day proved nothing, the unsupported note is a status on a div (never an aside, which axe forbids), and Run code is described by that note.
 * Decision: The app is told the browser has no Python through its python prop, the same switch the page sets from browserSupport, so the test needs no fake browser; a failed load is a runner factory that throws, which reads as failed, not unsupported.
 */
import { render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import App from '../../src/App.tsx'
import { TITLE_UNSUPPORTED_NOTE, UNSUPPORTED_NOTE } from '../../src/app/support.ts'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { startTypedFight } from '../../src/core/typedFight.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import type { PythonRunner } from '../../src/runner/pythonRunner.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { BOOTING_NOTE, FAILED_NOTE, PASS_BUTTON } from '../../src/screens/TypedScreen.tsx'
import { TUTORIAL_PASSED_LINE } from '../../src/screens/RunEndScreen.tsx'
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

// Checks the title tells the player before a run that typed rounds won't work here, and that they can still play by passing them.
test('the title shows the unsupported browser note with the pass sentence', () => {
  render(<App storage={memoryStorage()} arena={quietArena} editor="plain" python={false} />)
  expect(TITLE_UNSUPPORTED_NOTE).toBe(`${UNSUPPORTED_NOTE} You can still play: typed rooms can be passed, for no reward.`)
  expect(screen.getByText(TITLE_UNSUPPORTED_NOTE, { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks a supported browser shows no such note on the title.
test('a supported browser shows no unsupported note', () => {
  render(<App storage={memoryStorage()} arena={quietArena} editor="plain" python={true} />)
  expect(screen.queryByText(UNSUPPORTED_NOTE, { ignore: NOT_SHOWN })).not.toBeInTheDocument()
  expect(screen.queryByText(TITLE_UNSUPPORTED_NOTE, { ignore: NOT_SHOWN })).not.toBeInTheDocument()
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

// Checks Pass on this room shows in a browser that can't run Python, is the one accent action with Run code beside it plain, and clears the room with no HP lost.
test('Pass on this room takes the accent and clears the room', async () => {
  expect(PASS_BUTTON).toBe('Pass on this room')
  const state = typedRoom()
  render(<App storage={memoryStorage()} initial={state} arena={quietArena} editor="plain" python={false} />)
  const pass = screen.getByRole('button', { name: PASS_BUTTON })
  expect(pass).toHaveAttribute('data-variant', 'accent')
  expect(screen.getByRole('button', { name: 'Run code' })).not.toHaveAttribute('data-variant', 'accent')
  expect(document.querySelectorAll('[data-variant="accent"]')).toHaveLength(1)
  await userEvent.setup().click(pass)
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
  expect(document.querySelector('.room[data-room="tut-t1"]')).toHaveAttribute('data-state', 'done')
})

// Checks the unsupported note is a status on a plain div, since axe's aria-allowed-role forbids role status on an aside.
test('the unsupported note is a status on an element that allows it', () => {
  render(<App storage={memoryStorage()} initial={typedRoom()} arena={quietArena} editor="plain" python={false} />)
  const note = screen.getAllByRole('status').find((el) => el.textContent?.includes(UNSUPPORTED_NOTE))!
  expect(note.tagName).toBe('DIV')
  expect(document.querySelector('aside[role="status"]')).toBeNull()
})

// Checks Run code in a browser that can't run Python is described by the unsupported note, so a screen reader hears why it does nothing.
test('Run code points at the unsupported note', () => {
  render(<App storage={memoryStorage()} initial={typedRoom()} arena={quietArena} editor="plain" python={false} />)
  expect(screen.getByRole('button', { name: 'Run code' })).toHaveAccessibleDescription(expect.stringContaining(UNSUPPORTED_NOTE))
})

// Checks a supported browser never offers the pass, while Python boots or once it is ready.
test('a supported browser has no Pass on this room', () => {
  const make = (): PythonRunner => ({ ready: new Promise(() => undefined), run: () => new Promise(() => undefined), dispose: () => undefined })
  render(<App storage={memoryStorage()} initial={typedRoom()} arena={quietArena} runner={make} editor="plain" python={true} />)
  expect(screen.queryByRole('button', { name: PASS_BUTTON })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Run code' })).toHaveAttribute('data-variant', 'accent')
})

// Checks a runner that failed to load keeps its Try again and never gets the pass, since the player's browser can run Python.
test('a failed load keeps Try again and gets no Pass on this room', async () => {
  // Makes no runner, the way a page with no Worker fails.
  const broken = (): PythonRunner => {
    throw new Error('no worker')
  }
  render(<App storage={memoryStorage()} initial={typedRoom()} arena={quietArena} runner={broken} editor="plain" python={true} />)
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
  expect(screen.getByText(FAILED_NOTE, { exact: false, ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: PASS_BUTTON })).not.toBeInTheDocument()
})

// Builds the tutorial's run end after its Logic Bomb, beaten or passed.
function tutorialEnd(passed: boolean): GameState {
  let s = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startTutorial' })
  s = { ...s, roomId: 'tut-rest', visited: ['tut-moth', 'tut-t1', 'tut-beetle', 'tut-t2', 'tut-t3', 'tut-rest'] }
  s = gameReducer(s, { type: 'enterRoom', roomId: 'boss' })
  if (passed) return gameReducer(s, { type: 'passRoom' })
  for (const id of s.typed!.challengeIds) {
    const challenge = PYTHON_CHALLENGES[id]
    const result: RoundResult = {
      status: 'passed',
      tests: challenge.valueTests.map((_, i) => ({ label: `test ${i + 1}`, passed: true, expected: 'ok', got: 'ok' })),
      behavior: challenge.behaviorChecks.map((c) => ({ kind: c.kind, passed: true })),
      stdout: '',
    }
    s = gameReducer(s, { type: 'typedResult', result, nowMs: 1 })
  }
  return gameReducer(s, { type: 'continue' })
}

// Checks a first day finished by passing its typed rooms says in words that it proved nothing, and names no boss as defused.
test('the tutorial run end after a pass says no concepts were proved', () => {
  expect(TUTORIAL_PASSED_LINE).toBe("You passed a typed room, so this first day didn't prove any concepts. Card fights still count.")
  const state = tutorialEnd(true)
  expect(state.screen).toBe('runEnd')
  render(<App storage={memoryStorage()} initial={state} arena={quietArena} editor="plain" python={false} />)
  expect(screen.getByRole('heading', { level: 1, name: 'Run won' })).toBeInTheDocument()
  expect(screen.getByText(TUTORIAL_PASSED_LINE)).toBeInTheDocument()
  expect(screen.getByText('You made it past the Logic Bomb.')).toBeInTheDocument()
  expect(screen.queryByText(/defused/)).not.toBeInTheDocument()
  expect(screen.queryByText(/Concepts proved/)).not.toBeInTheDocument()
  expect(document.body.textContent).not.toMatch(/\u2014/)
})

// Checks a first day won in Python keeps its usual run end with no pass line.
test('the tutorial run end with no pass has no pass line', () => {
  const state = tutorialEnd(false)
  expect(state.screen).toBe('runEnd')
  render(<App storage={memoryStorage()} initial={state} arena={quietArena} editor="plain" />)
  expect(screen.queryByText(TUTORIAL_PASSED_LINE)).not.toBeInTheDocument()
  expect(screen.getByText('The Logic Bomb is defused.')).toBeInTheDocument()
})

// Checks a passed Logic Bomb's walk down says the floor is done and the room was passed, never that the bomb was defused or the floor cleared.
test('the between floors screen after a passed Logic Bomb says it was passed', () => {
  let s = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'pass-between', difficulty: 'student' })
  const parent = s.floor!.rooms.find((r) => r.next.includes('boss'))!
  s = gameReducer({ ...s, roomId: parent.id, visited: ['start', parent.id] }, { type: 'enterRoom', roomId: 'boss' })
  s = gameReducer(s, { type: 'passRoom' })
  expect(s.screen).toBe('betweenFloors')
  render(<App storage={memoryStorage()} initial={s} arena={quietArena} editor="plain" python={false} />)
  expect(screen.getByRole('heading', { level: 1, name: 'Floor 1 done' })).toBeInTheDocument()
  expect(screen.getByText(/You passed the Logic Bomb's room, so floor 1 isn't counted as cleared\./)).toBeInTheDocument()
  expect(screen.queryByText(/defused|Floor 1 cleared/)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Go down to floor 2' })).toHaveAttribute('data-variant', 'accent')
})
