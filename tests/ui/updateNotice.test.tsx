/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the new version note: a part of the game that fails to load asks the site for its version, and only a clearly newer version shows the note and Reload; anything else keeps today's behavior.
 * Decision: A fake fetcher answers for /version.json and the failing parts are made to fail on purpose (the arena by a rejecting mount, CodeMirror by a module that throws, the runner by a boot that rejects), so every path is reached in jsdom. HP is checked after each failure because a load problem is never the player's fault.
 */
import { render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../src/App.tsx'
import { UPDATE_NOTE } from '../../src/app/UpdateNotice.tsx'
import type { Fetcher } from '../../src/app/version.ts'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { startTypedFight } from '../../src/core/typedFight.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import type { PythonRunner } from '../../src/runner/pythonRunner.ts'
import { FAILED_NOTE } from '../../src/screens/TypedScreen.tsx'
import { memoryStorage } from './support/memoryStorage.ts'

vi.mock('../../src/screens/typed/CodeMirrorEditor.tsx', () => {
  throw new Error('Failed to fetch dynamically imported module')
})

/** Text matchers skip the live region, which repeats notes for screen readers. */
const NOT_SHOWN = '.visually-hidden, script, style'

/** A fake fetcher and how many times it was asked. */
interface FakeSite {
  fetcher: Fetcher
  calls: () => number
}

// Makes a fetcher that answers /version.json with the given version, or fails like an offline page.
function site(answer: string | 'offline'): FakeSite {
  let calls = 0
  // Answers one version request.
  const fetcher: Fetcher = async () => {
    calls += 1
    if (answer === 'offline') throw new TypeError('Failed to fetch')
    return new Response(JSON.stringify({ version: answer }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  return { fetcher, calls: () => calls }
}

// Builds a game standing in the first tutorial fight.
function fightRoom(): GameState {
  let state = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startTutorial' })
  const first = state.floor!.rooms.find((r) => r.kind === 'fight')!
  state = gameReducer(state, { type: 'enterRoom', roomId: first.id })
  return state
}

// Builds a game standing in the first tutorial typed room.
function typedRoom(): GameState {
  const state = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startTutorial' })
  const room = state.floor!.rooms.find((r) => r.id === 'tut-t1')!
  const typed = startTypedFight(room, { hp: state.run!.hp, maxHp: state.run!.maxHp }, 0)
  return { ...state, screen: 'typed', roomId: room.id, visited: [...state.visited, room.id], typed }
}

// An arena whose Phaser part never arrives.
const brokenArena = (): Promise<ArenaHandle> => Promise.reject(new Error('Failed to fetch dynamically imported module'))

// A working arena that does nothing.
const quietArena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })

// Makes a runner whose boot fails.
function brokenRunner(): PythonRunner {
  const ready = Promise.reject(new Error('boot failed'))
  ready.catch(() => undefined)
  return { ready, run: () => Promise.reject(new Error('not booted')), dispose: () => undefined }
}

// Makes a runner that boots and never runs anything.
function idleRunner(): PythonRunner {
  return { ready: Promise.resolve(), run: () => new Promise(() => undefined), dispose: () => undefined }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

// Checks a fight whose arena fails to load, with a newer version online, shows the note and its Reload as the one accent.
test('an arena that fails to load with a newer version online shows the new version note', async () => {
  const state = fightRoom()
  const hp = state.run!.hp
  render(<App storage={memoryStorage()} initial={state} arena={brokenArena} runner={idleRunner} editor="plain" fetcher={site('9.9.9+new').fetcher} />)
  expect(await screen.findByText(UPDATE_NOTE, { ignore: NOT_SHOWN })).toBeInTheDocument()
  const reload = screen.getByRole('button', { name: 'Reload' })
  expect(reload).toHaveAttribute('data-variant', 'accent')
  expect(document.querySelectorAll('[data-variant="accent"]')).toHaveLength(1)
  expect(screen.getAllByText(`HP ${hp} of ${state.run!.maxHp}`).length).toBeGreaterThan(0)
})

// Checks Reload reloads the page.
test('Reload reloads the page', async () => {
  const reloads = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload: reloads })
  render(<App storage={memoryStorage()} initial={fightRoom()} arena={brokenArena} runner={idleRunner} editor="plain" fetcher={site('9.9.9+new').fetcher} />)
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Reload' }))
  expect(reloads).toHaveBeenCalledTimes(1)
})

// Checks an arena failure while the site can't be reached leaves the fight going with no note.
test('an arena that fails to load while offline shows no note and the fight goes on', async () => {
  const offline = site('offline')
  render(<App storage={memoryStorage()} initial={fightRoom()} arena={brokenArena} runner={idleRunner} editor="plain" fetcher={offline.fetcher} />)
  await waitFor(() => expect(offline.calls()).toBe(1))
  expect(screen.queryByText(UPDATE_NOTE, { ignore: NOT_SHOWN })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'End turn' })).toBeInTheDocument()
})

// Checks a working arena never asks the site for its version.
test('a fight whose arena loads never checks for a new version', async () => {
  const online = site('9.9.9+new')
  render(<App storage={memoryStorage()} initial={fightRoom()} arena={quietArena} runner={idleRunner} editor="plain" fetcher={online.fetcher} />)
  await screen.findByRole('button', { name: 'End turn' })
  await new Promise((r) => setTimeout(r, 50))
  expect(online.calls()).toBe(0)
})

// Checks CodeMirror failing to load keeps the plain editor and checks for a new version once.
test('CodeMirror failing to load keeps the plain editor and checks once', async () => {
  const current = site('0.0.0+test')
  render(<App storage={memoryStorage()} initial={typedRoom()} arena={quietArena} runner={idleRunner} editor="codemirror" fetcher={current.fetcher} />)
  await waitFor(() => expect(current.calls()).toBe(1))
  expect(screen.getByRole('textbox', { name: 'Your Python' })).toBeInTheDocument()
  expect(screen.queryByText(UPDATE_NOTE, { ignore: NOT_SHOWN })).not.toBeInTheDocument()
})

// Checks a runner that fails to load, with a newer version online, shows the new version note in place of the failed-to-load note.
test('a runner that fails with a newer version online shows the new version note instead of Try again', async () => {
  const state = typedRoom()
  render(<App storage={memoryStorage()} initial={state} arena={quietArena} runner={brokenRunner} editor="plain" fetcher={site('9.9.9+new').fetcher} />)
  expect(await screen.findByText(UPDATE_NOTE, { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.queryByText(FAILED_NOTE, { ignore: NOT_SHOWN })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  expect(screen.getByText(`HP ${state.run!.hp} of ${state.run!.maxHp}`)).toBeInTheDocument()
})

// Checks a runner that fails while the site can't be reached shows today's failed-to-load note with Try again.
test('a runner that fails while offline shows the failed-to-load note with Try again', async () => {
  const state = typedRoom()
  render(<App storage={memoryStorage()} initial={state} arena={quietArena} runner={brokenRunner} editor="plain" fetcher={site('offline').fetcher} />)
  expect(await screen.findByText(FAILED_NOTE, { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  expect(screen.queryByText(UPDATE_NOTE, { ignore: NOT_SHOWN })).not.toBeInTheDocument()
  expect(screen.getByText(`HP ${state.run!.hp} of ${state.run!.maxHp}`)).toBeInTheDocument()
})
