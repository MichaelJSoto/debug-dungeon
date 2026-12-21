/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Checks that the Memory Leak's sketch, a decoration that loads lazily, can never take the boss room down with it: while its load is held or after it fails, the room keeps its heading, the leak's words, the editor, Run code and the test list, and a later room asks for the sketch again.
 * Decision: The sketch's import sits behind LEAK_SKETCH_LOADER, so these tests hold it or make it fail the way a slow or broken network would. They live in a file of their own because the screen keeps a sketch that has arrived for every later room, and the typed screen's own tests load it for real; here no test lets it arrive until the last one, which proves the retry. A fake runner answers with written results and the plain textarea stands in for CodeMirror, as in the typed screen's tests. Version 1.1 (stage 6, Task 8): the sketch's blob, its water and the pool's hatch are held to fingerprints of their paths as they stood before the pool took the shared sketch settings, so sharing them changed not one byte of the drawing, and the pool's settings are the shared pencil with only its own overrides.
 */
import { createHash } from 'node:crypto'
import { render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../src/App.tsx'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import type { Room } from '../../src/core/floor.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { startTypedFight } from '../../src/core/typedFight.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import type { PythonRunner } from '../../src/runner/pythonRunner.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import { SCREEN_CRASHED_NOTE, SCREEN_FAILED_NOTE } from '../../src/screens/ScreenStandIn.tsx'
import { LEAK_SKETCH_LOADER } from '../../src/screens/TypedScreen.tsx'
import { LEAK_POOL_OPTIONS, LeakSketch } from '../../src/screens/typed/LeakSketch.tsx'
import { SKETCH_OPTIONS } from '../../src/screens/typed/sketchPaths.ts'
import { memoryStorage } from './support/memoryStorage.ts'

/** Text matchers skip the live region, which repeats notes for screen readers. */
const NOT_SHOWN = '.visually-hidden, script, style'

/** How long a run plus the tests ticking in may take here. */
const RUN_WAIT = { timeout: 4000 }

/** The Memory Leak's room on floor 3, with its three challenges. */
const LEAK_ROOM: Room = { id: 'f3-boss', kind: 'boss', bugId: 'memoryLeak', next: [], challengeIds: ['leak-1', 'leak-2', 'leak-3'] }

// Makes a fake runner whose run answers with the next result in the list.
function fakeRunner(results: RoundResult[]): PythonRunner {
  return {
    ready: Promise.resolve(),
    // Answers with the next result.
    run: async () => {
      const next = results.shift()
      if (next === undefined) throw new Error('no result')
      return next
    },
    dispose: () => undefined,
  }
}

// Builds a game standing in the Memory Leak's room at full HP.
function leakRoom(): GameState {
  const state = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'leak-sketch-ui', difficulty: 'student' })
  const typed = startTypedFight(LEAK_ROOM, { hp: state.run!.hp, maxHp: state.run!.maxHp }, 0)
  return { ...state, screen: 'typed', roomId: LEAK_ROOM.id, visited: [...state.visited, LEAK_ROOM.id], typed }
}

// Makes a failed leak-1 result: the first value test misses, the rest and the with check pass.
function leakMiss(): RoundResult {
  const c = PYTHON_CHALLENGES['leak-1']
  return {
    status: 'failed',
    tests: c.valueTests.map((_, i) => ({ label: `test ${i + 1}`, passed: i !== 0, expected: "'a'", got: i === 0 ? "'a\\n'" : "'a'" })),
    behavior: c.behaviorChecks.map((b) => ({ kind: b.kind, passed: true })),
    stdout: '',
  }
}

// Renders the app on the leak's room with the plain editor and the fake runner, and returns a way to take it off the page.
function renderLeak(results: RoundResult[]): () => void {
  // Stands in for the Phaser arena, which a typed round never mounts.
  const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })
  const runner = fakeRunner(results)
  return render(<App storage={memoryStorage()} initial={leakRoom()} arena={arena} runner={() => runner} editor="plain" />).unmount
}

// Runs one missed round and checks the room still works around the sketch's box: the words, the editor, Run code and the test list.
async function missAndCheckRoom(): Promise<void> {
  const user = userEvent.setup()
  expect(screen.getByRole('heading', { level: 1, name: 'Memory Leak' })).toBeInTheDocument()
  expect(screen.queryByText(SCREEN_FAILED_NOTE, { ignore: NOT_SHOWN })).toBeNull()
  expect(screen.queryByText(SCREEN_CRASHED_NOTE, { ignore: NOT_SHOWN })).toBeNull()
  await user.type(screen.getByRole('textbox', { name: 'Your Python' }), '# try')
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(screen.getByText('HP 36 of 40')).toBeInTheDocument(), RUN_WAIT)
  const line = screen.getByText('The leak rises: the next miss costs 5', { ignore: NOT_SHOWN })
  expect(line.closest('.leak')!.querySelector('.leak-sketch-wait')).toHaveAttribute('aria-hidden', 'true')
  expect(within(line.closest('.leak')!.nextElementSibling as HTMLElement).getByRole('list', { name: 'Tests' })).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Your Python' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Run code' })).not.toHaveAttribute('aria-disabled')
  expect(document.querySelector('.leak-sketch')).toBeNull()
  expect(screen.queryByText(SCREEN_FAILED_NOTE, { ignore: NOT_SHOWN })).toBeNull()
}

afterEach(() => {
  vi.restoreAllMocks()
})

// Checks a sketch load that never finishes leaves its box in place and the whole room usable, the leak's words included.
test('a held leak sketch load keeps the boss room, its words, editor and test list usable', async () => {
  vi.spyOn(LEAK_SKETCH_LOADER, 'load').mockImplementation(() => new Promise(() => undefined))
  renderLeak([leakMiss()])
  expect(document.querySelector('.leak-sketch-wait')).toBeInTheDocument()
  await missAndCheckRoom()
})

// Checks a sketch load that fails leaves its box in place, never the screen's failed-to-load note, and a later room asks for the sketch again and draws it.
test('a failed leak sketch load keeps the boss room usable, and the next room tries again', async () => {
  const load = vi.spyOn(LEAK_SKETCH_LOADER, 'load').mockImplementation(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')))
  const unmount = renderLeak([leakMiss()])
  await waitFor(() => expect(load).toHaveBeenCalled())
  await missAndCheckRoom()
  unmount()
  load.mockRestore()
  renderLeak([])
  await waitFor(() => expect(document.querySelector('.leak-sketch')).toHaveAttribute('data-level', '0'), RUN_WAIT)
})

// Fingerprints a list of painted paths, so a test can hold today's drawing to the byte without keeping every path in the file.
function fingerprint(paths: Element[]): string {
  const text = paths.map((path) => `${path.getAttribute('class')} ${path.getAttribute('d')}`).join('\n')
  return `${paths.length} ${createHash('sha256').update(text).digest('hex')}`
}

// Checks the leak's pool, its blob and its water draw exactly the paths they drew before the pool shared the sketch settings: the fingerprints are of the paths as they stood on Dec 21, before the change.
test("the leak's pool paths are unchanged", () => {
  const { container, unmount } = render(<LeakSketch misses={0} />)
  const water = [...container.querySelectorAll('.leak-water path')]
  const hatch = water.filter((path) => path.getAttribute('class') === 'leak-hatch')
  const blob = [...container.querySelectorAll('svg > path')]
  expect(fingerprint(hatch.slice(0, 1))).toBe('1 2a1a373c3d3932be41f69386dea4673c09993b43a1991c7875a665a6c20588f1')
  expect(fingerprint(water)).toBe('5 1e4c82e19a69fe34242b0fd7dcaae5e4636776dcc576b999b6db67b2227594c9')
  expect(fingerprint(blob)).toBe('17 8914f4adf78760e59ab4f086226fd98dbef5dcb4413b84e0f78e87a5368fe1bb')
  unmount()
})

// Checks the pool starts from the sketch settings the other sketches share and overrides only what makes it a sparse, steady soft hatch.
test('LeakSketch uses SKETCH_OPTIONS', () => {
  expect(LEAK_POOL_OPTIONS).toEqual({ ...SKETCH_OPTIONS, seed: 99, stroke: 'none', fill: 'ink', fillStyle: 'hachure', hachureGap: 14, fillWeight: 1.2, roughness: 1, bowing: 1 })
  expect(LEAK_POOL_OPTIONS.strokeWidth).toBe(SKETCH_OPTIONS.strokeWidth)
})
