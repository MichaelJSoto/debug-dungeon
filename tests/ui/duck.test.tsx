/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.12
 * Intent: Checks the Rubber Duck on screen: Ask the duck shows only after a failed run, as a plain button with the count beside it, is off and looks off with a reason in words when no ducks are left, and opens the Duck's note, which quotes the code that failed and stays until the next run; the shop sells ducks up to three; the tutorial's first typed room gives the gift note once.
 * Decision: A fake runner answers with results written for each test and the plain textarea stands in for CodeMirror, as in the typed screen's own tests, so every state is reached in jsdom without Pyodide; the browser test runs a real failed run and asks the real Duck. The note loads lazily, so tests wait for it with findBy. Version 1.1 (stage 5, Task 10 fix): a paid duck's note survives a reload, since the ask is logged with the code it was about, and an older ask with no code shows no note and breaks nothing; a press spends a duck only once the note's part has arrived, so a failed download then a retry costs one duck; Ask is off while a run is on its way; asking lowers the count the next failed run shows; and a failed load leaves focus on Try again. The download tests load a fresh copy of the app and the note's loader, as the lazy screen tests do, so the note's part hasn't arrived yet and its loader can be made to fail. Version 1.2 (stage 5, Task 10 fix round 2): typing after a reloaded, retried note keeps focus in the editor and leaves the note the same element, and a press whose load fails after a new run says nothing about it. Version 1.3 (stage 5, Task 10 fix round 3): the gift note is named "Senior dev's note about your rubber duck", and the first typed room's two notes are checked to have names that never contain each other, matched the way a browser test matches a name (any part, any case), so a search for one finds only that one. Version 1.4 (stage 5, final fix): buying the third duck moves focus to the desk-full line that takes Buy's place, and a purchase with room left keeps it on Buy. Version 1.5 (stage 5): with no ducks left the button carries duck-out, the class that draws it dashed and soft, and it doesn't while a run is on its way with ducks left, since that state lasts only until the result arrives; the browser test checks the drawn look. Version 1.6 (stage 5 leftovers): the shop's pitch and the gift note also name a missed rule, since a round can fail on a rule alone and the Duck's note explains that rule. Version 1.7 (stage 6, Task 7): Ask the duck, off while a run is on its way, is described by "Wait for the run to finish." and a press says it; and a note that showed and then broke on a later redraw (a later render that throws, made here with a rerender) hands focus to its stand-in rather than the page. Version 1.8 (stage 6, Task 11): the gift note waits for the first typed room's first failed run and sits beside Ask the duck, after the challenge, so the checks of where it shows and of the two notes' names run after a failed run. Version 1.9 (stage 6, Task 11 fix round 1): the gift note shows beside Ask the duck in any first-day typed room while the free duck is unspent, so a player who fails first in the second room meets it there; once the duck is spent, or in a shuffled run, it never shows. Version 1.10 (stage 6, Task 11): the TypeError note is found by its opening, Python's own words were, since it no longer repeats the free note's first sentence. Version 1.11 (stage 6): a press of Ask the duck brings the whole note into view once, not only its heading, and typing afterwards never scrolls to it again. Version 1.12 (stage 7): the count names ducks, and the first day's line with none left is checked.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../src/App.tsx'
import { appReducer } from '../../src/app/appState.ts'
import type { AppState } from '../../src/app/appState.ts'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { SENIOR_DEV_NOTES } from '../../src/content/seniorDevNotes.ts'
import { rewardOffers } from '../../src/core/rewards.ts'
import { DUCK_PITCH } from '../../src/screens/ShopScreen.tsx'
import { createRng } from '../../src/core/rng.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { startTypedFight } from '../../src/core/typedFight.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import type { GameAction } from '../../src/game/actions.ts'
import { writeRunLog } from '../../src/game/runLog.ts'
import { BLOCKED_MESSAGE, TIMEOUT_MESSAGE } from '../../src/runner/messages.ts'
import type { PythonRunner } from '../../src/runner/pythonRunner.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import { greedyPlays } from '../support/greedyPlayer.ts'
import { memoryStorage } from './support/memoryStorage.ts'

/** Text matchers skip the live region, which repeats notes for screen readers. */
const NOT_SHOWN = '.visually-hidden, script, style'

/** How long a run plus the tests ticking in may take here. */
const RUN_WAIT = { timeout: 4000 }

/** The Duck's note's accessible name. */
const NOTE_NAME = "The duck's note"

/** The gift note's accessible name, apart from the lesson note above it. */
const GIFT_NAME = "Senior dev's note about your rubber duck"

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

// Checks the button is plain, Run code keeps the accent, and the count beside it reads "2 ducks left" and describes it.
test('askButtonShowsCountAndIsPlain: plain, Run code keeps the accent, and the count reads 2 ducks left', async () => {
  const user = userEvent.setup()
  renderAt(typedRoom('tut-t1', { ducks: 2 }), fakeRunner([failed()]))
  await runOnce(user)
  const ask = askButton()!
  expect(ask).toHaveAttribute('data-variant', 'plain')
  expect(ask).not.toHaveAttribute('aria-disabled')
  expect(ask).not.toHaveClass('duck-out')
  expect(screen.getByRole('button', { name: 'Run code' })).toHaveAttribute('data-variant', 'accent')
  expect(document.querySelectorAll('main [data-variant="accent"]')).toHaveLength(1)
  expect(ask).toHaveAccessibleDescription('2 ducks left')
  expect(screen.getByText('2 ducks left', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks that with no ducks the button stays in view but off, is marked to look off, says why in words, and a press spends nothing and opens nothing.
test('noDucksDisablesAskWithAReason: off, with the reason in words, and a press does nothing', async () => {
  const user = userEvent.setup()
  renderAt(typedRoom('elite', { ducks: 0 }), fakeRunner([failed()]))
  await runOnce(user)
  const ask = askButton()!
  expect(ask).toHaveAttribute('aria-disabled', 'true')
  expect(ask).toHaveClass('duck-out')
  expect(ask).toHaveAccessibleDescription('No ducks left. The shop sells them for 15 Bug Bounty.')
  await user.click(ask)
  expect(screen.queryByRole('complementary', { name: NOTE_NAME })).toBeNull()
  expect(askButton()).not.toBeNull()
})

// Checks the first day's line says when the shop has more, since that day has no shop, and a press says the same aloud.
test('with no ducks on the first day the line says the shop comes later', async () => {
  const user = userEvent.setup()
  renderAt(typedRoom('tut-t1', { ducks: 0 }), fakeRunner([failed()]))
  await runOnce(user)
  const words = 'No ducks left today. After your first day, the shop sells more.'
  expect(askButton()).toHaveAccessibleDescription(words)
  await user.click(askButton()!)
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent(words))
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
  expect(within(note).getByText(/Python's own words were/)).toBeInTheDocument()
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

// Records every scroll asked of the page in calls until the returned function puts things back; jsdom has no scrollIntoView of its own.
function recordScrolls(): { scrolled: ReturnType<typeof vi.fn>; restore: () => void } {
  const scrolled = vi.fn()
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: scrolled, configurable: true, writable: true })
  return { scrolled, restore: () => delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView }
}

// Checks a press of Ask the duck brings the whole note into view, once, not only the heading that takes focus.
test('asking brings the whole note into view once', async () => {
  const user = userEvent.setup()
  const { scrolled, restore } = recordScrolls()
  try {
    renderAt(typedRoom('tut-t1', { ducks: 1 }), fakeRunner([failed()]))
    await runOnce(user)
    await user.click(askButton()!)
    const note = await screen.findByRole('complementary', { name: NOTE_NAME }, RUN_WAIT)
    await waitFor(() => expect(within(note).getByRole('heading', { name: NOTE_NAME })).toHaveFocus())
    expect(scrolled.mock.contexts.filter((el) => el === note)).toHaveLength(1)
    expect(scrolled.mock.calls[scrolled.mock.contexts.indexOf(note)]).toMatchObject([{ block: 'nearest' }])
    await user.type(editor(), '# still here')
    expect(scrolled.mock.contexts.filter((el) => el === note)).toHaveLength(1)
  } finally {
    restore()
  }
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

// Checks buying the third duck moves focus from Buy, which goes, to the desk-full line in its place, so focus never drops to the page.
test('buying the third duck moves focus to the desk-full line', async () => {
  const user = userEvent.setup()
  renderAt(onShop(45, 2))
  const row = screen.getByRole('region', { name: 'Rubber Duck' })
  await user.click(within(row).getByRole('button', { name: 'Buy for 15 Bug Bounty' }))
  const full = within(row).getByText('Your desk only fits three ducks.')
  expect(full).toHaveFocus()
  expect(full).toHaveAttribute('tabindex', '-1')
})

// Checks buying a duck that leaves room for more keeps focus on Buy.
test('buying a duck with room left keeps focus on Buy', async () => {
  const user = userEvent.setup()
  renderAt(onShop(45, 0))
  const row = screen.getByRole('region', { name: 'Rubber Duck' })
  await user.click(within(row).getByRole('button', { name: 'Buy for 15 Bug Bounty' }))
  expect(within(row).getByRole('button', { name: 'Buy for 15 Bug Bounty' })).toHaveFocus()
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

// Checks the shop's pitch and the tutorial gift note promise all three things the Duck can explain: the line that broke, the first test missed and a rule not followed.
test('duckPromiseCoversARuleMiss: the pitch and the gift note name the line, the test and the rule', () => {
  const gift = SENIOR_DEV_NOTES['tut-duck'].lines.join(' ')
  for (const words of [DUCK_PITCH, gift]) {
    expect(words).toMatch(/line that broke/)
    expect(words).toMatch(/first test/)
    expect(words).toMatch(/rule/)
  }
})

// Checks the gift note waits for the first day's first failed run and then sits beside Ask the duck, under the round's own note, so it never stands between the player and the challenge; it shows in whichever first-day typed room that run fails while the free duck is unspent (a player who passes the first room first try meets it in the second), and never once the duck is spent or in a shuffled run.
test('tutorialGiftNoteShowsOnce: beside Ask the duck while the free duck is unspent', async () => {
  const user = userEvent.setup()
  let unmount = renderAt(typedRoom('tut-t1'), fakeRunner([failed()]))
  expect(screen.queryByRole('complementary', { name: GIFT_NAME })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  const ask = await screen.findByRole('button', { name: 'Ask the duck' }, RUN_WAIT)
  const gift = screen.getByRole('complementary', { name: GIFT_NAME })
  expect(gift).toHaveTextContent(SENIOR_DEV_NOTES['tut-duck'].lesson)
  expect(gift).toHaveTextContent('Ask the duck')
  expect(gift.compareDocumentPosition(ask) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  const challenge = screen.getByRole('heading', { level: 2, name: /^Challenge/ })
  expect(challenge.compareDocumentPosition(gift) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(screen.getByRole('complementary', { name: 'Note from the senior dev' })).toBeInTheDocument()
  unmount()
  unmount = renderAt(typedRoom('tut-t2'), fakeRunner([failed()]))
  expect(screen.queryByRole('complementary', { name: GIFT_NAME })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  const laterAsk = await screen.findByRole('button', { name: 'Ask the duck' }, RUN_WAIT)
  const laterGift = screen.getByRole('complementary', { name: GIFT_NAME })
  expect(laterGift.compareDocumentPosition(laterAsk) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  unmount()
  unmount = renderAt(typedRoom('tut-t2', { ducks: 0 }), fakeRunner([failed()]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await screen.findByRole('button', { name: 'Ask the duck' }, RUN_WAIT)
  expect(screen.queryByRole('complementary', { name: GIFT_NAME })).toBeNull()
  unmount()
  renderAt(typedRoom('elite', { ducks: 1 }), fakeRunner([failed()]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await screen.findByRole('button', { name: 'Ask the duck' }, RUN_WAIT)
  expect(screen.queryByRole('complementary', { name: GIFT_NAME })).toBeNull()
})

/** The first typed room's lesson note's accessible name. */
const LESSON_NAME = 'Note from the senior dev'

// Turns a name into a pattern that matches it as any part of a longer name in any case, the way a browser test's role search matches by default.
function partOf(name: string): RegExp {
  return new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
}

// Checks the tutorial's first typed room has two senior dev notes with different names, and that a search for either name, matched on any part of a name, finds only its own note.
test('the first typed room has two notes with different accessible names', async () => {
  const user = userEvent.setup()
  renderAt(typedRoom('tut-t1'), fakeRunner([failed()]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await screen.findByRole('button', { name: 'Ask the duck' }, RUN_WAIT)
  const lesson = screen.getByRole('complementary', { name: LESSON_NAME })
  const gift = screen.getByRole('complementary', { name: GIFT_NAME })
  expect(lesson).not.toBe(gift)
  expect(lesson).toHaveTextContent(SENIOR_DEV_NOTES['tut-t1'].lesson)
  expect(gift).toHaveTextContent(SENIOR_DEV_NOTES['tut-duck'].lesson)
  expect(screen.getAllByRole('complementary', { name: partOf(LESSON_NAME) })).toEqual([lesson])
  expect(screen.getAllByRole('complementary', { name: partOf(GIFT_NAME) })).toEqual([gift])
})

/** The code the reload tests' failed run was sent with: line 2 adds a number to text. */
const FAILED_CODE = 'def add_bonus(text):\n    return text + 3'

/** What a failed download of a lazy part says, the way a browser words it. */
const NO_NETWORK = 'Failed to fetch dynamically imported module'

// Puts the real loaders back after each test.
afterEach(() => {
  vi.restoreAllMocks()
})

// Plays the tutorial through the moth to the first typed room, fails it on line 2, and asks the duck with the given ask, the way the page would log it.
function askedInTutorial(ask: GameAction): AppState {
  let s: AppState = { game: initialGame(structuredClone(DEFAULT_SAVE), false), log: null }
  s = ([{ type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' }] as GameAction[]).reduce(appReducer, s)
  for (let turn = 0; turn < 40 && s.game.screen === 'fight'; turn++) {
    const plays = greedyPlays(s.game.fight!).map((uid): GameAction => ({ type: 'playCard', uid }))
    s = [...plays, { type: 'endTurn' } as GameAction].reduce(appReducer, s)
  }
  for (let i = 0; i < 5 && s.game.screen !== 'map'; i++) s = appReducer(s, s.game.screen === 'reward' ? { type: 'chooseReward', pick: 'skip' } : { type: 'continue' })
  const actions: GameAction[] = [{ type: 'enterRoom', roomId: 'tut-t1' }, { type: 'typedStart', nowMs: 0 }, { type: 'typedResult', result: typeError(), nowMs: 1000 }, ask]
  return actions.reduce(appReducer, s)
}

// Makes a storage holding a saved run that asked the duck with the given ask, the way a reload finds it.
function savedAsk(ask: GameAction): Storage {
  const app = askedInTutorial(ask)
  expect(app.game.run!.ducks).toBe(0)
  expect(app.log!.actions.at(-1)).toEqual(ask)
  const storage = memoryStorage()
  writeRunLog(storage, app.log!)
  return storage
}

// Stands in for the Phaser arena in the reload and download tests.
const fakeArena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })

/** A version check that finds no newer version. */
const noUpdate = async () => new Response('', { status: 404 })

// Loads a fresh copy of the app and the Duck's note loader, with the note's part not fetched yet, and makes every load of it fail while failing.on is true.
async function freshApp() {
  vi.resetModules()
  const { default: FreshApp } = await import('../../src/App.tsx')
  const loader = await import('../../src/screens/typed/loadDuckNote.ts')
  const real = loader.DUCK_NOTE_LOADER.load
  const failing = { on: true }
  const load = vi.spyOn(loader.DUCK_NOTE_LOADER, 'load').mockImplementation(() => (failing.on ? Promise.reject(new TypeError(NO_NETWORK)) : real()))
  return { FreshApp, failing, load }
}

// Checks Review Focus for I1: a paid duck's note comes back after a reload, from the logged ask and its code, with the same quote and no second duck spent.
test('a paid duck note survives a reload', async () => {
  const user = userEvent.setup()
  const storage = savedAsk({ type: 'askDuck', code: FAILED_CODE })
  render(<App storage={storage} arena={fakeArena} runner={() => fakeRunner([]).runner} editor="plain" fetcher={noUpdate} />)
  await user.click(screen.getByRole('button', { name: 'Continue run' }))
  const note = await screen.findByRole('complementary', { name: NOTE_NAME }, RUN_WAIT)
  expect(within(note).getByText('Line 2')).toBeInTheDocument()
  expect(note.querySelector('.duck-quote code')!.textContent).toBe('    return text + 3')
  expect(within(note).getByText(/Python's own words were/)).toBeInTheDocument()
  expect(within(note).getByRole('heading', { name: NOTE_NAME })).not.toHaveFocus()
  expect(askButton()).toBeNull()
})

// Checks an ask logged before asks carried code replays (the duck stays spent) and simply shows no note and no Ask, with Run code still working.
test('an older ask with no code replays and shows no note', async () => {
  const user = userEvent.setup()
  const fake = fakeRunner([failed()])
  const storage = savedAsk({ type: 'askDuck' })
  render(<App storage={storage} arena={fakeArena} runner={() => fake.runner} editor="plain" fetcher={noUpdate} />)
  await user.click(screen.getByRole('button', { name: 'Continue run' }))
  await screen.findByRole('button', { name: 'Run code' }, RUN_WAIT)
  expect(screen.getByText('TypeError on line 2')).toBeInTheDocument()
  expect(screen.queryByRole('complementary', { name: NOTE_NAME })).toBeNull()
  expect(screen.queryByText(/line null/)).toBeNull()
  expect(askButton()).toBeNull()
  await runOnce(user)
  expect(askButton()).toHaveAccessibleDescription('No ducks left today. After your first day, the shop sells more.')
})

// Checks Ask the duck stays in view but off while the next run is on its way, without the out-of-ducks look, since ducks are left.
test('Ask is off while a run is on its way', async () => {
  const user = userEvent.setup()
  renderAt(typedRoom('tut-t1', { ducks: 2 }), fakeRunner([failed()]))
  await runOnce(user)
  expect(askButton()).not.toHaveAttribute('aria-disabled')
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  expect(askButton()).toHaveAttribute('aria-disabled', 'true')
  expect(askButton()).not.toHaveClass('duck-out')
  await user.click(askButton()!)
  expect(screen.queryByRole('complementary', { name: NOTE_NAME })).toBeNull()
})

// Checks asking spends one duck: the next failed run shows one fewer beside Ask.
test('asking lowers the count the next failed run shows', async () => {
  const user = userEvent.setup()
  renderAt(typedRoom('tut-t1', { ducks: 2 }), fakeRunner([failed(), failed()]))
  await runOnce(user)
  expect(askButton()).toHaveAccessibleDescription('2 ducks left')
  await user.click(askButton()!)
  await screen.findByRole('complementary', { name: NOTE_NAME }, RUN_WAIT)
  await runOnce(user)
  expect(askButton()).toHaveAccessibleDescription('1 duck left')
  expect(screen.getByText('1 duck left', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks a press whose note part fails to download keeps Ask with focus, says no duck was spent, and a retry that loads spends exactly one duck.
test('a failed note load then a retry costs one duck', async () => {
  const { FreshApp, failing, load } = await freshApp()
  const user = userEvent.setup()
  const typed = await import('../../src/screens/TypedScreen.tsx')
  render(<FreshApp storage={memoryStorage()} initial={typedRoom('tut-t1', { ducks: 2 })} arena={fakeArena} runner={() => fakeRunner([failed(), failed()]).runner} editor="plain" fetcher={noUpdate} />)
  await screen.findByRole('button', { name: 'Run code' }, RUN_WAIT)
  await runOnce(user)
  await user.click(askButton()!)
  expect(await screen.findByText(typed.DUCK_ASK_FAILED, { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(askButton()).toHaveFocus()
  expect(askButton()).toHaveAccessibleDescription('2 ducks left')
  expect(screen.queryByRole('complementary', { name: NOTE_NAME })).toBeNull()
  failing.on = false
  await user.click(askButton()!)
  const note = await screen.findByRole('complementary', { name: NOTE_NAME }, RUN_WAIT)
  await waitFor(() => expect(within(note).getByRole('heading', { name: NOTE_NAME })).toHaveFocus())
  expect(screen.queryByText(typed.DUCK_WAIT, { ignore: NOT_SHOWN })).toBeNull()
  expect(load).toHaveBeenCalled()
  await runOnce(user)
  expect(askButton()).toHaveAccessibleDescription('1 duck left')
})

// Checks a note that fails to load after a reload offers Try again, and a Try again that fails again leaves focus on the new Try again, never on the page.
test('focus after a failed note load lands on Try again', async () => {
  const { FreshApp, failing } = await freshApp()
  const user = userEvent.setup()
  const typed = await import('../../src/screens/TypedScreen.tsx')
  const storage = savedAsk({ type: 'askDuck', code: FAILED_CODE })
  render(<FreshApp storage={storage} arena={fakeArena} runner={() => fakeRunner([]).runner} editor="plain" fetcher={noUpdate} />)
  await user.click(screen.getByRole('button', { name: 'Continue run' }))
  expect(await screen.findByText(typed.DUCK_FAILED, { ignore: NOT_SHOWN }, RUN_WAIT)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus())
  expect(document.activeElement).not.toBe(document.body)
  failing.on = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  const note = await screen.findByRole('complementary', { name: NOTE_NAME }, RUN_WAIT)
  await waitFor(() => expect(within(note).getByRole('heading', { name: NOTE_NAME })).toHaveFocus())
  expect(note.querySelector('.duck-quote code')!.textContent).toBe('    return text + 3')
})

// Checks fix round 2: after a reload, a failed load, Try again and the note opening, typing in the editor keeps focus there and the note stays the same element.
test('typing after a retried note keeps focus in the editor and the note in place', async () => {
  const { FreshApp, failing } = await freshApp()
  const user = userEvent.setup()
  const typed = await import('../../src/screens/TypedScreen.tsx')
  const storage = savedAsk({ type: 'askDuck', code: FAILED_CODE })
  render(<FreshApp storage={storage} arena={fakeArena} runner={() => fakeRunner([]).runner} editor="plain" fetcher={noUpdate} />)
  await user.click(screen.getByRole('button', { name: 'Continue run' }))
  expect(await screen.findByText(typed.DUCK_FAILED, { ignore: NOT_SHOWN }, RUN_WAIT)).toBeInTheDocument()
  failing.on = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  const note = await screen.findByRole('complementary', { name: NOTE_NAME }, RUN_WAIT)
  const heading = within(note).getByRole('heading', { name: NOTE_NAME })
  await waitFor(() => expect(heading).toHaveFocus())
  await user.type(editor(), 'xy')
  expect(editor()).toHaveFocus()
  expect(editor().value.endsWith('xy')).toBe(true)
  expect(screen.getByRole('complementary', { name: NOTE_NAME })).toBe(note)
  expect(within(note).getByRole('heading', { name: NOTE_NAME })).toBe(heading)
  expect(heading).not.toHaveFocus()
})

// Checks fix round 2: a press whose note load fails only after Run code was pressed again shows and says nothing about that old press under the new run, and spends nothing.
test('a note load that fails after a new run says nothing about the old press', async () => {
  const { FreshApp, load } = await freshApp()
  let refuse: (error: Error) => void = () => undefined
  load.mockImplementation(() => new Promise((_, no) => (refuse = no)))
  const user = userEvent.setup()
  const typed = await import('../../src/screens/TypedScreen.tsx')
  render(<FreshApp storage={memoryStorage()} initial={typedRoom('tut-t1', { ducks: 2 })} arena={fakeArena} runner={() => fakeRunner([failed(), failed()]).runner} editor="plain" fetcher={noUpdate} />)
  await screen.findByRole('button', { name: 'Run code' }, RUN_WAIT)
  await runOnce(user)
  await user.click(askButton()!)
  await runOnce(user)
  await act(async () => {
    refuse(new TypeError(NO_NETWORK))
    await new Promise((done) => setTimeout(done, 60))
  })
  expect(screen.queryByText(typed.DUCK_ASK_FAILED)).toBeNull()
  expect(askButton()).toHaveAccessibleDescription('2 ducks left')
  expect(askButton()).not.toHaveAttribute('aria-disabled')
})

// Checks Ask the duck, off while the next run is on its way, is described by why in words, and a press says the same, so a screen reader hears the reason and not only that it is off.
test('Ask the duck is described by "Wait for the run to finish." while code runs', async () => {
  const user = userEvent.setup()
  renderAt(typedRoom('tut-t1', { ducks: 2 }), fakeRunner([failed()]))
  await runOnce(user)
  expect(askButton()).toHaveAccessibleDescription('2 ducks left')
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  expect(askButton()).toHaveAttribute('aria-disabled', 'true')
  expect(askButton()).toHaveAccessibleDescription('Wait for the run to finish.')
  expect(screen.getByText('Wait for the run to finish.', { ignore: NOT_SHOWN })).toBeInTheDocument()
  await user.click(askButton()!)
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent('Wait for the run to finish.'))
})

// Checks a Duck note that showed and then broke on a later redraw hands focus to its fallback, so focus never drops to the page.
test('a Duck note that fails on a later redraw moves focus to its fallback', async () => {
  const { FreshApp, failing, load } = await freshApp()
  failing.on = false
  const real = (await import('../../src/screens/typed/DuckNote.tsx')).DuckNote
  const breaking = { on: false }
  // Draws the real note until breaking.on, then throws the way a note that broke while showing would.
  const Breaks: typeof real = (props) => {
    if (breaking.on) throw new Error('The note broke.')
    return real(props)
  }
  load.mockImplementation(async () => ({ DuckNote: Breaks }))
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const user = userEvent.setup()
  const typed = await import('../../src/screens/TypedScreen.tsx')
  const props = { storage: memoryStorage(), initial: typedRoom('tut-t1', { ducks: 2 }), arena: fakeArena, runner: () => fakeRunner([failed()]).runner, editor: 'plain' as const, fetcher: noUpdate }
  const { rerender } = render(<FreshApp {...props} />)
  await screen.findByRole('button', { name: 'Run code' }, RUN_WAIT)
  await runOnce(user)
  await user.click(askButton()!)
  const note = await screen.findByRole('complementary', { name: NOTE_NAME }, RUN_WAIT)
  await waitFor(() => expect(within(note).getByRole('heading', { name: NOTE_NAME })).toHaveFocus())
  breaking.on = true
  rerender(<FreshApp {...props} />)
  const crashed = await screen.findByText(typed.DUCK_CRASHED, { ignore: NOT_SHOWN })
  expect(screen.queryByRole('complementary', { name: NOTE_NAME })).toBeNull()
  await waitFor(() => expect(crashed.closest('.duck-crashed')).toHaveFocus())
  expect(document.activeElement).not.toBe(document.body)
  expect(log).toHaveBeenCalled()
})
