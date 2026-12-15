/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks when the Python runner starts: not while the first fight is still loading, as soon as its arena has loaded (or failed), and at once when a run is picked up past its first room.
 * Decision: The phone speed check found Pyodide's download competing with the first fight, so the runner now waits for the first fight to be on screen. These tests pin the moments with a runner factory that counts its calls and an arena the test resolves by hand.
 */
import { act, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import App from '../../src/App.tsx'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { startTypedFight } from '../../src/core/typedFight.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import type { PythonRunner } from '../../src/runner/pythonRunner.ts'
import { memoryStorage } from './support/memoryStorage.ts'

// Makes a runner factory that counts how many runners it made.
function counting() {
  return vi.fn((): PythonRunner => ({ ready: new Promise(() => undefined), run: () => new Promise(() => undefined), dispose: () => undefined }))
}

// Makes an arena whose mount the test settles by hand.
function heldArena(): { arena: () => Promise<ArenaHandle>; load(): void; fail(): void } {
  let resolve: (h: ArenaHandle) => void = () => undefined
  let reject: (e: Error) => void = () => undefined
  const mount = new Promise<ArenaHandle>((res, rej) => {
    resolve = res
    reject = rej
  })
  mount.catch(() => undefined)
  return {
    arena: () => mount,
    load: () => resolve({ send: () => undefined, destroy: () => undefined }),
    fail: () => reject(new Error('arena failed')),
  }
}

// Builds a game on the map at the start of the first day, before any room.
function firstMap(): GameState {
  return gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startTutorial' })
}

// Builds a game standing in the first tutorial typed room.
function typedRoom(): GameState {
  const state = firstMap()
  const room = state.floor!.rooms.find((r) => r.id === 'tut-t1')!
  const typed = startTypedFight(room, { hp: state.run!.hp, maxHp: state.run!.maxHp }, 0)
  return { ...state, screen: 'typed', roomId: room.id, visited: [...state.visited, room.id], typed }
}

// Checks the runner waits on the map and through the first fight's load, then starts once its arena is up.
test('the runner starts once the first fight has loaded, not before', async () => {
  const make = counting()
  const held = heldArena()
  render(<App storage={memoryStorage()} initial={firstMap()} arena={held.arena} runner={make} editor="plain" python={true} />)
  expect(make).not.toHaveBeenCalled()
  await userEvent.setup().click(document.querySelector<HTMLElement>('.room[data-state="next"]')!)
  await screen.findByRole('button', { name: 'End turn' })
  expect(make).not.toHaveBeenCalled()
  await act(async () => held.load())
  expect(make).toHaveBeenCalledTimes(1)
})

// Checks an arena that fails to load still lets the runner start.
test("the runner starts when the first fight's arena fails to load", async () => {
  const make = counting()
  const held = heldArena()
  render(<App storage={memoryStorage()} initial={firstMap()} arena={held.arena} runner={make} editor="plain" python={true} fetcher={async () => new Response('', { status: 404 })} />)
  await userEvent.setup().click(document.querySelector<HTMLElement>('.room[data-state="next"]')!)
  await screen.findByRole('button', { name: 'End turn' })
  await act(async () => held.fail())
  expect(make).toHaveBeenCalledTimes(1)
})

// Checks a run picked up in a typed room starts the runner at once.
test('a run picked up in a typed room starts the runner at once', () => {
  const make = counting()
  render(<App storage={memoryStorage()} initial={typedRoom()} runner={make} editor="plain" python={true} />)
  expect(make).toHaveBeenCalledTimes(1)
})
