/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: Checks the Rubber Duck on screen: Ask the duck shows only after a failed run, as a plain button with the count beside it, is off with a reason in words when no ducks are left, and opens the Duck's note, which quotes the code that failed and stays until the next run; the shop sells ducks up to three; the tutorial's first typed room gives the gift note once.
 * Decision: A fake runner answers with results written for each test and the plain textarea stands in for CodeMirror, as in the typed screen's own tests, so every state is reached in jsdom without Pyodide; the browser test runs a real failed run and asks the real Duck. The note loads lazily, so tests wait for it with findBy.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { SENIOR_DEV_NOTES } from '../../src/content/seniorDevNotes.ts'
import { rewardOffers } from '../../src/core/rewards.ts'
import { createRng } from '../../src/core/rng.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { startTypedFight } from '../../src/core/typedFight.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import { BLOCKED_MESSAGE, TIMEOUT_MESSAGE } from '../../src/runner/messages.ts'
import type { PythonRunner } from '../../src/runner/pythonRunner.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import { memoryStorage } from './support/memoryStorage.ts'

/** Text matchers skip the live region, which repeats notes for screen readers. */
const NOT_SHOWN = '.visually-hidden, script, style'

/** How long a run plus the tests ticking in may take here. */
const RUN_WAIT = { timeout: 4000 }

/** The Duck's note's accessible name. */
const NOTE_NAME = "The duck's note"

/** The gift note's accessible name, apart from the lesson note above it. */
const GIFT_NAME = 'Note from the senior dev about your rubber duck'

/** A fake runner, what it was asked to run, and a way to hold its next answer back. */
interface FakeRunner {
  runner: PythonRunner
  calls: { id: string; code: string }[]
}

// Makes a fake runner whose run answers with the next result in the list, or never answers when the list is empty.
function fakeRunner(results: RoundResult[]): FakeRunner {
  const calls: { id: string; code: string }[] = []
  const runner: PythonRunner = {
    ready: Promise.resolve(),
    // Records the call and answers with the next result, or waits forever when none is left.
    run: (id, code) => {
      calls.push({ id, code })
      const next = results.shift()
      return next === undefined ? new Promise<RoundResult>(() => undefined) : Promise.resolve(next)
    },
    dispose: () => undefined,
  }
  return { runner, calls }
}

// Builds a game standing in a typed room: one of the tutorial's typed rooms, or a shuffled run's elite, with the ducks and Bug Bounty given.
function typedRoom(where: 'tut-t1' | 'tut-t2' | 'elite', opts: { ducks?: number } = {}): GameState {
  let state = initialGame(structuredClone(DEFAULT_SAVE), false)
  state = where === 'elite' ? gameReducer(state, { type: 'startRun', seed: 'duck-ui', difficulty: 'student' }) : gameReducer(state, { type: 'startTutorial' })
  const room = where === 'elite' ? state.floor!.rooms.find((r) => r.kind === 'elite')! : state.floor!.rooms.find((r) => r.id === where)!
  const run = { ...state.run!, ducks: opts.ducks ?? state.run!.ducks }
  const typed = startTypedFight(room, { hp: run.hp, maxHp: run.maxHp }, 0)
  return { ...state, run, screen: 'typed', roomId: room.id, visited: [...state.visited, room.id], typed }
}

// Stands the player in a shuffled run's shop with the given Bug Bounty and ducks.
function onShop(bounty: number, ducks: number): GameState {
  const s = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'duck-ui', difficulty: 'student' })
  const room = s.floor!.rooms.find((r) => r.kind === 'shop')!
  return { ...s, screen: 'shop', roomId: room.id, visited: ['start', room.id], offers: rewardOffers(createRng('shop'), room.id), run: { ...s.run!, bounty, ducks } }
}

// Renders the app on a state with the plain editor, a fake runner and a fake arena, and returns a way to take it off the page.
function renderAt(state: GameState, fake: FakeRunner = fakeRunner([])): () => void {
  // Stands in for the Phaser arena, which these screens never mount.
  const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })
  return render(<App storage={memoryStorage()} initial={state} arena={arena} runner={() => fake.runner} editor="plain" />).unmount
}

// Returns the code box.
function editor(): HTMLTextAreaElement {
  return screen.getByRole('textbox', { name: 'Your Python' }) as HTMLTextAreaElement
}

// Makes a tutorial-t1 result where no test passes, with no error.
function failed(): RoundResult {
  return {
    status: 'failed',
    tests: [
      { label: "add_bonus('5')", passed: false, expected: '8', got: '5' },
      { label: "add_bonus('0')", passed: false, expected: '3', got: '0' },
      { label: "add_bonus('12')", passed: false, expected: '15', got: '12' },
    ],
    behavior: [],
    stdout: '',
  }
}

// Makes a tutorial-t1 result that stopped on Python's TypeError at line 2.
function typeError(): RoundResult {
  const message = 'can only concatenate str (not "int") to str'
  return { status: 'error', tests: [], behavior: [], stdout: '', error: { name: 'TypeError', line: 2, message, plain: 'Text and a number were added together.' } }
}

// Makes a tutorial-t1 result where every test passes.
function passed(): RoundResult {
  return { ...failed(), status: 'passed', tests: failed().tests.map((t) => ({ ...t, passed: true, got: t.expected })) }
}

/** A run stopped because its loop never ended. */
const TIMEOUT: RoundResult = { status: 'timeout', tests: [], behavior: [], stdout: '', error: { name: 'Timeout', line: null, message: TIMEOUT_MESSAGE, plain: TIMEOUT_MESSAGE } }

/** A run stopped at an import the dungeon blocks. */
const BLOCKED: RoundResult = { status: 'blocked', tests: [], behavior: [], stdout: '', error: { name: 'ImportBlocked', line: 1, message: BLOCKED_MESSAGE, plain: BLOCKED_MESSAGE } }

// Presses Run code and waits until the round has settled and the editor is open again.
async function runOnce(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(editor()).not.toHaveAttribute('readonly'), RUN_WAIT)
}

// Returns the Ask the duck button, or null when it isn't shown.
function askButton(): HTMLElement | null {
  return screen.queryByRole('button', { name: 'Ask the duck' })
}

// Checks Ask the duck is hidden before any run and after a pass, a timeout or a blocked import, and shows after a failed test run.
test('askButtonOnlyAfterAFailedRun: hidden before any run, after a pass, a timeout and a blocked import', async () => {
  const user = userEvent.setup()
  for (const result of [TIMEOUT, BLOCKED]) {
    const unmount = renderAt(typedRoom('tut-t1', { ducks: 2 }), fakeRunner([result]))
    expect(askButton()).toBeNull()
    await runOnce(user)
    expect(askButton(), result.status).toBeNull()
    unmount()
  }
  renderAt(typedRoom('tut-t1', { ducks: 2 }), fakeRunner([failed(), passed()]))
  await runOnce(user)
  expect(askButton()).not.toBeNull()
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await screen.findByRole('button', { name: 'Continue' }, RUN_WAIT)
  expect(askButton()).toBeNull()
})

// Checks the button is plain, Run code keeps the accent, and the count beside it reads "2 left" and describes it.
test('askButtonShowsCountAndIsPlain: plain, Run code keeps the accent, and the count reads 2 left', async () => {
  const user = userEvent.setup()
  renderAt(typedRoom('tut-t1', { ducks: 2 }), fakeRunner([failed()]))
  await runOnce(user)
  const ask = askButton()!
  expect(ask).toHaveAttribute('data-variant', 'plain')
  expect(ask).not.toHaveAttribute('aria-disabled')
  expect(screen.getByRole('button', { name: 'Run code' })).toHaveAttribute('data-variant', 'accent')
  expect(document.querySelectorAll('main [data-variant="accent"]')).toHaveLength(1)
  expect(ask).toHaveAccessibleDescription('2 left')
  expect(screen.getByText('2 left', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks that with no ducks the button stays in view but off, says why in words, and a press spends nothing and opens nothing.
test('noDucksDisablesAskWithAReason: off, with the reason in words, and a press does nothing', async () => {
  const user = userEvent.setup()
  renderAt(typedRoom('elite', { ducks: 0 }), fakeRunner([failed()]))
  await runOnce(user)
  const ask = askButton()!
  expect(ask).toHaveAttribute('aria-disabled', 'true')
  expect(ask).toHaveAccessibleDescription('No ducks left. The shop sells them for 15 Bug Bounty.')
  await user.click(ask)
  expect(screen.queryByRole('complementary', { name: NOTE_NAME })).toBeNull()
  expect(askButton()).not.toBeNull()
})

// Checks asking spends one duck and opens the note with the line from the code that failed, which stays while the player edits and goes when the next run starts.
test('noteStaysUntilNextRun: quotes the failed code, stays while editing, and goes at the next run', async () => {
  const user = userEvent.setup()
  const fake = fakeRunner([typeError()])
  renderAt(typedRoom('tut-t1', { ducks: 2 }), fake)
  await user.type(editor(), 'return text + 3')
  await runOnce(user)
  await user.click(askButton()!)
  const note = await screen.findByRole('complementary', { name: NOTE_NAME }, RUN_WAIT)
  await waitFor(() => expect(within(note).getByRole('heading', { name: NOTE_NAME })).toHaveFocus())
  expect(within(note).getByText('Line 2')).toBeInTheDocument()
  expect(note.querySelector('.duck-quote code')!.textContent).toBe('    return text + 3')
  expect(within(note).getByText(/Python can't do that with the kinds of values it was given/)).toBeInTheDocument()
  expect(note.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(askButton()).toBeNull()

  await user.clear(editor())
  await user.type(editor(), 'def add_bonus(text):\n    return int(text) + 3')
  const still = screen.getByRole('complementary', { name: NOTE_NAME })
  expect(still.querySelector('.duck-quote code')!.textContent).toBe('    return text + 3')
  expect(editor().value).toBe('def add_bonus(text):\n    return int(text) + 3')

  await user.click(screen.getByRole('button', { name: 'Run code' }))
  expect(screen.queryByRole('complementary', { name: NOTE_NAME })).toBeNull()
  expect(fake.calls.at(-1)!.code).toBe('def add_bonus(text):\n    return int(text) + 3')
})

// Checks a failed test run's note names the first test missed with what went in, what came out and what was wanted.
test('a failed test run note shows the first failing test in words', async () => {
  const user = userEvent.setup()
  renderAt(typedRoom('tut-t1', { ducks: 1 }), fakeRunner([failed()]))
  await runOnce(user)
  await user.click(askButton()!)
  const note = await screen.findByRole('complementary', { name: NOTE_NAME }, RUN_WAIT)
  expect(note.querySelector('.duck-failure')!.textContent).toBe("With '5', your code gave 5 but the senior dev wanted 8.")
  expect(note.querySelector('.duck-quote')).toBeNull()
})

// Checks the shop sells a duck with its price and count, and at three in place of Buy says the desk only fits three.
test('shopShowsDeskFullNote: sells a duck for 15, counts it, and says the desk is full at three', async () => {
  const user = userEvent.setup()
  renderAt(onShop(45, 2))
  const row = screen.getByRole('region', { name: 'Rubber Duck' })
  expect(within(row).getByText('You carry 2.')).toBeInTheDocument()
  const buy = within(row).getByRole('button', { name: 'Buy for 15 Bug Bounty' })
  expect(buy).toHaveAttribute('data-variant', 'plain')
  await user.click(buy)
  expect(screen.getByText('Bug Bounty 30', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(within(row).getByText('You carry 3.')).toBeInTheDocument()
  expect(within(row).getByText('Your desk only fits three ducks.')).toBeInTheDocument()
  expect(within(row).queryByRole('button')).toBeNull()
  expect(screen.getByRole('button', { name: 'Leave' })).toHaveAttribute('data-variant', 'accent')
})

// Checks a duck the player can't afford stays in view, off, with what it needs in words.
test('a duck the player cannot afford says it needs 15 Bug Bounty', async () => {
  const user = userEvent.setup()
  renderAt(onShop(10, 0))
  const row = screen.getByRole('region', { name: 'Rubber Duck' })
  const buy = within(row).getByRole('button', { name: /Needs 15 Bug Bounty/ })
  expect(buy).toHaveAttribute('aria-disabled', 'true')
  await user.click(buy)
  expect(within(row).getByText('You carry 0.')).toBeInTheDocument()
  expect(screen.getByText('Bug Bounty 10', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks the gift note shows at the tutorial's first typed room, under the lesson note, and not at its later typed rooms or in a shuffled run.
test('tutorialGiftNoteShowsOnce: at the first typed room only', () => {
  let unmount = renderAt(typedRoom('tut-t1'))
  const gift = screen.getByRole('complementary', { name: GIFT_NAME })
  expect(gift).toHaveTextContent(SENIOR_DEV_NOTES['tut-duck'].lesson)
  expect(gift).toHaveTextContent('Ask the duck')
  expect(screen.getByRole('complementary', { name: 'Note from the senior dev' })).toBeInTheDocument()
  unmount()
  unmount = renderAt(typedRoom('tut-t2'))
  expect(screen.queryByRole('complementary', { name: GIFT_NAME })).toBeNull()
  unmount()
  renderAt(typedRoom('elite'))
  expect(screen.queryByRole('complementary', { name: GIFT_NAME })).toBeNull()
})
