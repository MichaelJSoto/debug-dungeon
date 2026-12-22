/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 2.16
 * Intent: Checks the typed round screen: who is speaking on both floors, the starter code, running code, the test list, errors and timeouts, a runner that fails to load, hints, long output, the code keys, a failed behavior row's why line, the Logic Bomb played by touch from its first wire to Continue, and on touch screens the layout that keeps Run code above the code keys row.
 * Decision: A fake Python runner answers with results written for each test and the plain textarea stands in for CodeMirror, so every screen state can be reached in jsdom without Pyodide. The real editor and runner are covered by the browser test. The touch play-through keeps the phone's floor 2 failure from being blamed on the screen's round logic: once a press reaches Run code, the last wire always ends on Continue. jsdom draws nothing, so the code keys layout is checked in two parts: the DOM shape its rules depend on (the run row and the keys row as children of the screen marked has-keys, only on a touch screen), and the stylesheet's rules themselves, read as text; the browser test measures the drawn boxes. Version 1.8 (stage 5, Task 7): each floor 3 typed bug opens its room in its own voice, with its name as the heading and its spec intro.
 Version 1.9 (stage 5, Task 8): the Memory Leak's room shows its sketch with a water line that rises one level with each miss and says beside the test list what the next miss costs (4, then 5, then 6); the miss cost by Run code follows the same number, and no other room shows the leak.
 Version 2.0 (stage 5): the sketch loads lazily, so the tests wait for it to appear while the words beside it never wait; a miss that loses the leak's fight leaves the next miss's cost out of the spoken summary. Version 2.1 (stage 5, Task 11): with a stand-in visual viewport, the screen carries the open keyboard's height as --keyboard-inset, and the stylesheet lifts both the sticky run row and the fixed code keys row by it, so Run code rises with the keys. Version 2.2 (stage 5, Task 11 fix): with a mouse the screen sets no --keyboard-inset at all, even when the visual viewport reports a keyboard's worth of lost height. Version 2.3 (stage 5, Task 12 fix round 1): the Leak's tuned numbers: a miss costs 4 and each miss adds 1, and the fight a miss loses starts at 4 HP. Version 2.4 (stage 6, Task 1): rooms are built with today's rules marker, as the app starts them; a Beginner run's button reads Full hint (free on Beginner) and opens with no Bug Bounty, and Student's reads Full hint (10 Bug Bounty). Version 2.5 (stage 6, Task 5): the senior dev's walkthroughs. A room built on a difficulty other than the run's gets that difficulty's full hint price too, as a run started on it would. On Beginner after the first day, a round of an untaught tier opens its walkthrough by itself under the header without moving focus, and the save remembers the tier (read back from the stored save, since seeing one is not a run move); a taught tier stays shut behind Walk me through it, whose press opens the round's tier with focus on the heading, again on every press, and Got it hands focus back to the button. A new round re-runs the rule, so the Hydra's second head opens Functions after Got it on Lists, while the Memory Leak's later rounds stay shut, its button opening at each round's own part and every part counting as tier 7. A player with no Basics meets Basics first, leading on to the round's tier, and opening a walkthrough keeps the no-hints bonus. Student has no panel and no button. Version 2.6 (stage 6, Task 5 fix round 1): the first day runs on Beginner but has neither the panel nor Walk me through it, since walkthroughs start after it. Version 2.7 (stage 6, Task 9): a run that waits for the next fresh Python shows the booting note while the runner says it waits, the note goes once the round is sent, and the wait costs no HP. Version 2.8 (stage 6, Task 11): a run whose results would start low on the screen or under it brings them into view once as they start to tick in, with focus left on Run code, and results already in view stay put; jsdom lays nothing out, so the results block's place is faked and the scroll recorded. A walkthrough that opened by itself starts with a quiet Skip to the challenge that moves focus to the challenge; one the player opened has none. A miss that takes the last HP keeps the screen on its result, HP 0, with a line saying so and Continue in Run code's place, and the run end then names the bug. Version 2.9 (stage 6, Task 11 fix round 1): the losing round's spoken summary ends with the last HP line, which also describes Continue, and the lost round shows no Syntax hint or Full hint button; a leak miss that loses the fight now ends its summary with that line. Version 2.10 (stage 6, Task 11): the audit's medium findings: the Type some Python heading, Tests to pass with ink dots, the pass green on a passed row, the phone grid for test rows, the printed first difference in words and as a mark, a timeout's miss cost, the last HP warning beside Run code, Full hint (0 Bug Bounty) with its no-hints bonus line only where a bonus is paid, and a draft that comes back after a reload only for a round with a result. A test standing in for a reload unmounts the app and renders it again from the state after the round. Version 2.11 (stage 6, Task 11): the Beginner syntax hint is read from its region's text, since its code is now drawn as code. Version 2.12 (stage 6, Task 11 fix round 1): the spoken summary counts tests, as Tests to pass does; in the leak's room a timeout after one miss at 8 HP says the 4 HP it took, not its cost of 5, and with HP at or under the next cost the last HP warning by Run code replaces the rise sentence. Version 2.13 (stage 6, Task 11 fix round 4): a free full hint is named Full hint (free on Beginner) on a Beginner run and on the first day, as the design says, and a Beginner run from before the hint was free still names its 10 Bug Bounty. Version 2.14 (stage 6): a list that starts in view but ends under a laptop screen is brought up whole once it has ticked in, after a miss and after a pass, and a list too tall to show beside Continue leaves the page alone, while a miss too tall to show beside Run code still comes into view. The stand-in for a scroll now moves the results into view, as a real one does. Version 2.15 (stage 6): the speed bonus goes by the player's own time: a long wait for Python keeps it, over every challenge in the room, and a slow player still loses it. Version 2.16 (stage 7): the problem note, the printed test's words, the booting note, the Tab tip and the matching hint buttons are checked, and the screen's own words are imported instead of copied.
 */
import { readFileSync } from 'node:fs'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../src/App.tsx'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { TYPED_BUGS } from '../../src/core/bugs.ts'
import type { AnyBugId } from '../../src/core/bugs.ts'
import type { Room } from '../../src/core/floor.ts'
import { fullHintCost, startTypedFight } from '../../src/core/typedFight.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { RULES_VERSION } from '../../src/game/actions.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import { TIMEOUT_MESSAGE } from '../../src/runner/messages.ts'
import type { PythonRunner } from '../../src/runner/pythonRunner.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { TestList } from '../../src/screens/typed/TestList.tsx'
import { BOOTING_NOTE, EDITOR_TIP, WALK_ME } from '../../src/screens/TypedScreen.tsx'
import { memoryStorage } from './support/memoryStorage.ts'

/** Text matchers skip the live region, which repeats notes for screen readers. */
const NOT_SHOWN = '.visually-hidden, script, style'

/** How long a run plus the tests ticking in may take here. */
const RUN_WAIT = { timeout: 4000 }

/** A fake runner and what it was asked to run. */
interface FakeRunner {
  runner: PythonRunner
  calls: { id: string; code: string }[]
  finishBoot(): void
}

// Makes a fake runner whose run answers with the next result in the list, or rejects when the entry is an Error.
function fakeRunner(results: (RoundResult | Error)[], opts: { booted?: boolean } = {}): FakeRunner {
  const calls: { id: string; code: string }[] = []
  let finishBoot = () => {}
  const ready = opts.booted === false ? new Promise<void>((resolve) => (finishBoot = resolve)) : Promise.resolve()
  const runner: PythonRunner = {
    ready,
    // Records the call and answers with the next result once booted.
    run: async (id, code) => {
      calls.push({ id, code })
      await ready
      const next = results.shift()
      if (next === undefined || next instanceof Error) throw next ?? new Error('no result')
      return next
    },
    dispose: () => undefined,
  }
  return { runner, calls, finishBoot: () => finishBoot() }
}

// Builds a game standing in a typed room: the tutorial's first note, or a shuffled run's elite or boss, started with today's rules marker as the app starts one.
function typedRoom(where: 'tut-t1' | 'boss' | 'elite', opts: { difficulty?: 'beginner' | 'student'; bounty?: number; hp?: number } = {}): GameState {
  let state = initialGame(structuredClone(DEFAULT_SAVE), false)
  state =
    where === 'tut-t1'
      ? gameReducer(state, { type: 'startTutorial', rules: RULES_VERSION })
      : gameReducer(state, { type: 'startRun', seed: 'typed-ui', difficulty: opts.difficulty ?? 'student', rules: RULES_VERSION })
  const room = where === 'tut-t1' ? state.floor!.rooms.find((r) => r.id === 'tut-t1')! : state.floor!.rooms.find((r) => r.kind === where)!
  const run = { ...state.run!, bounty: opts.bounty ?? state.run!.bounty, hp: opts.hp ?? state.run!.hp }
  if (opts.difficulty !== undefined) Object.assign(run, { difficulty: opts.difficulty, fullHintCost: fullHintCost(opts.difficulty, RULES_VERSION) })
  const typed = startTypedFight(room, { hp: run.hp, maxHp: run.maxHp }, 0)
  return { ...state, run, screen: 'typed', roomId: room.id, visited: [...state.visited, room.id], typed }
}

// Renders the app on a typed room with the plain editor, the fake runner and a fake arena, and returns the storage the app writes the save to.
function renderTyped(state: GameState, fake: FakeRunner): Storage {
  // Stands in for the Phaser arena, which a typed round never mounts.
  const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })
  const storage = memoryStorage()
  render(<App storage={storage} initial={state} arena={arena} runner={() => fake.runner} editor="plain" />)
  return storage
}

// Returns the code box.
function editor(): HTMLTextAreaElement {
  return screen.getByRole('textbox', { name: 'Your Python' }) as HTMLTextAreaElement
}

// Makes a result for tutorial-t1 where the given tests pass.
function t1Result(passed: [boolean, boolean, boolean], status: RoundResult['status'] = passed.every(Boolean) ? 'passed' : 'failed'): RoundResult {
  const rows: [string, string][] = [
    ["add_bonus('5')", '8'],
    ["add_bonus('0')", '3'],
    ["add_bonus('12')", '15'],
  ]
  return {
    status,
    tests: rows.map(([label, expected], i) => ({ label, passed: passed[i], expected, got: passed[i] ? expected : `'${label.slice(11, -2)}3'` })),
    behavior: [],
    stdout: '',
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

// Checks the first tutorial note opens with its def line ready in the editor.
test('tutorial-t1 opens with def add_bonus(text): in the editor', () => {
  renderTyped(typedRoom('tut-t1'), fakeRunner([]))
  expect(screen.getByRole('heading', { level: 1, name: 'Type some Python' })).toBeInTheDocument()
  expect(screen.getByText("The senior dev's note says bonus points arrive as text. Return the number plus 3.")).toBeInTheDocument()
  expect(editor().value).toBe('def add_bonus(text):\n    ')
  expect(screen.getByRole('button', { name: 'Run code' })).toHaveAttribute('data-variant', 'accent')
})

// Checks Run code sends the editor's code and locks the editor until the answer comes back.
test('Run code sends the code to the runner and locks the editor until the result', async () => {
  const user = userEvent.setup()
  const fake = fakeRunner([t1Result([false, false, false])], { booted: false })
  renderTyped(typedRoom('tut-t1'), fake)
  await user.type(editor(), 'return text + 3')
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  expect(fake.calls).toEqual([{ id: 'tutorial-t1', code: 'def add_bonus(text):\n    return text + 3' }])
  expect(editor()).toHaveAttribute('readonly')
  await act(async () => fake.finishBoot())
  await waitFor(() => expect(editor()).not.toHaveAttribute('readonly'), RUN_WAIT)
})

// Checks a failed round lists every test with what went in, what was expected and what came out.
test('a failed result lists each test with input, expected and got', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('tut-t1'), fakeRunner([t1Result([true, false, false])]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  const list = await screen.findByRole('list', { name: 'Tests' })
  await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3), RUN_WAIT)
  const rows = within(list).getAllByRole('listitem')
  expect(rows[0]).toHaveTextContent("Passed add_bonus('5') Expected 8 Got 8")
  expect(rows[1]).toHaveTextContent("Didn't pass add_bonus('0') Expected 3 Got '03'")
  await waitFor(() => expect(screen.getByText('HP 37 of 40')).toBeInTheDocument(), RUN_WAIT)
})

// Checks passing the tutorial note's only challenge, then Continue, leaves the round.
test('a passed result shows the next screen after the last challenge', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('tut-t1'), fakeRunner([t1Result([true, true, true])]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  const next = await screen.findByRole('button', { name: 'Continue' }, RUN_WAIT)
  expect(within(screen.getByRole('list', { name: 'Tests' })).getAllByText('Passed')).toHaveLength(3)
  await user.click(next)
  expect(screen.getByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
})

// Checks a bug room's win goes to the bug report.
test('a passed elite round shows the bug report after Continue', async () => {
  const user = userEvent.setup()
  const passed: RoundResult = { status: 'passed', tests: [{ label: 'output', passed: true, expected: '1\n2', got: '1\n2' }], behavior: [], stdout: '1\n2\n' }
  renderTyped(typedRoom('elite'), fakeRunner([passed]))
  expect(screen.getByRole('heading', { level: 1, name: 'Off-by-One Spider' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await user.click(await screen.findByRole('button', { name: 'Continue' }, RUN_WAIT))
  expect(screen.getByRole('heading', { level: 2, name: 'What it did' })).toBeInTheDocument()
})

// Checks a floor 2 boss room opens in the Hydra's voice: its name as the heading and the spec's intro, before its first head.
test("a Hydra room shows the Hydra's name and intro", () => {
  const base = typedRoom('boss')
  const room: Room = { id: 'f2-boss', kind: 'boss', bugId: 'spaghettiHydra', next: [], challengeIds: ['hydra-1', 'hydra-2', 'hydra-3'] }
  const typed = startTypedFight(room, { hp: base.run!.hp, maxHp: base.run!.maxHp }, 0)
  renderTyped({ ...base, roomId: room.id, typed }, fakeRunner([]))
  expect(screen.getByRole('heading', { level: 1, name: 'Spaghetti Code Hydra' })).toBeInTheDocument()
  expect(screen.getByText(TYPED_BUGS.spaghettiHydra.intro)).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 2, name: 'Challenge 1 of 3' })).toBeInTheDocument()
})

// Checks each floor 3 typed bug opens a room in its own voice: its name as the heading and the spec's intro, before its first challenge.
test.each([
  ['recursionWraith', 'Recursion Wraith', ['wraith-copies']],
  ['boilerplateGolem', 'Boilerplate Golem', ['golem-parts']],
  ['danglingFileGhost', 'Dangling File Ghost', ['ghost-lines']],
  ['memoryLeak', 'Memory Leak', ['leak-1', 'leak-2', 'leak-3']],
] as const)('a %s room shows its name and intro', (bugId, name, challengeIds) => {
  const base = typedRoom('boss')
  const room: Room = { id: 'f3-room', kind: 'boss', bugId, next: [], challengeIds: [...challengeIds] }
  const typed = startTypedFight(room, { hp: base.run!.hp, maxHp: base.run!.maxHp }, 0)
  renderTyped({ ...base, roomId: room.id, typed }, fakeRunner([]))
  expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument()
  expect(screen.getByText(TYPED_BUGS[bugId].intro)).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 2, name: `Challenge 1 of ${challengeIds.length}` })).toBeInTheDocument()
})

// Checks the boss poses its three challenges one after another.
test('the boss shows 3 challenges in order', async () => {
  const user = userEvent.setup()
  const pass: RoundResult = { status: 'passed', tests: [], behavior: [], stdout: '' }
  renderTyped(typedRoom('boss'), fakeRunner([{ ...pass }, { ...pass }]))
  expect(screen.getByRole('heading', { level: 1, name: 'Logic Bomb' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 2, name: 'Challenge 1 of 3' })).toBeInTheDocument()
  expect(editor().value).toBe('def wire_color(n):\n    ')
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await user.click(await screen.findByRole('button', { name: 'Next challenge' }, RUN_WAIT))
  expect(screen.getByRole('heading', { level: 2, name: 'Challenge 2 of 3' })).toHaveFocus()
  expect(editor().value).toMatch(/^def count_live\(/)
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await user.click(await screen.findByRole('button', { name: 'Next challenge' }, RUN_WAIT))
  expect(screen.getByRole('heading', { level: 2, name: 'Challenge 3 of 3' })).toBeInTheDocument()
  expect(editor().value).toMatch(/^def cut_until_red\(/)
})

// Makes a passing result for a challenge with one passed row for each of its value tests and behavior checks, as Pyodide answers.
function passedRows(id: string): RoundResult {
  const challenge = PYTHON_CHALLENGES[id]
  return {
    status: 'passed',
    tests: challenge.valueTests.map((_, i) => ({ label: `test ${i + 1}`, passed: true, expected: 'ok', got: 'ok' })),
    behavior: challenge.behaviorChecks.map((check) => ({ kind: check.kind, passed: true })) as RoundResult['behavior'],
    stdout: '',
  }
}

// Checks the phone path through the Logic Bomb: with the code keys showing, touch presses on Run code and Next challenge reach Continue on the last wire and then the report.
test('touch presses on a phone take the Logic Bomb from wire 1 to Continue and the report', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener: () => {}, removeEventListener: () => {} }))
  const user = userEvent.setup()
  // Presses an element with a finger: touch down and up, as a phone does.
  const tap = (target: Element) => user.pointer([{ keys: '[TouchA]', target }])
  const wires = ['bomb-1', 'bomb-2', 'bomb-3']
  const fake = fakeRunner(wires.map(passedRows))
  renderTyped(typedRoom('boss'), fake)
  expect(screen.getByRole('group', { name: 'Code keys' })).toBeInTheDocument()
  for (const i of wires.keys()) {
    expect(screen.getByRole('heading', { level: 2, name: `Challenge ${i + 1} of 3` })).toBeInTheDocument()
    await tap(screen.getByRole('button', { name: 'Run code' }))
    await tap(await screen.findByRole('button', { name: i + 1 < wires.length ? 'Next challenge' : 'Continue' }, RUN_WAIT))
  }
  expect(fake.calls.map((call) => call.id)).toEqual(wires)
  expect(screen.getByRole('heading', { level: 2, name: 'What it did' })).toBeInTheDocument()
})

// Checks the count reaches 0 as soon as the only challenge passes, before Continue is pressed.
test('Tests to pass is 0 once the last challenge has passed', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('tut-t1'), fakeRunner([t1Result([true, true, true])]))
  expect(screen.getByText('Tests to pass: 3')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await screen.findByRole('button', { name: 'Continue' }, RUN_WAIT)
  expect(screen.getByText('Tests to pass: 0')).toBeInTheDocument()
})

// Checks a passed boss challenge leaves only the later challenges' checks, before Next challenge is pressed.
test('Tests to pass drops to the later challenges once the first wire has passed', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('boss'), fakeRunner([{ status: 'passed', tests: [], behavior: [], stdout: '' }]))
  expect(screen.getByText('Tests to pass: 15')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await screen.findByRole('button', { name: 'Next challenge' }, RUN_WAIT)
  expect(screen.getByText('Tests to pass: 11')).toBeInTheDocument()
})

// Checks there is one dot for every check left, even for the boss, which has the most.
test('the dots match the number of checks left', () => {
  renderTyped(typedRoom('boss'), fakeRunner([]))
  expect(screen.getByText('Tests to pass: 15')).toBeInTheDocument()
  expect(document.querySelectorAll('.check-mark')).toHaveLength(15)
})

// Checks printed output is listed as the lines the player would see, with Expected and Got side by side, and no output says so.
test('a printed output check shows its lines, and no output says nothing', async () => {
  const user = userEvent.setup()
  const failed: RoundResult = { status: 'failed', tests: [{ label: 'output', passed: false, expected: '1\n2\n3', got: '' }], behavior: [], stdout: '' }
  renderTyped(typedRoom('elite'), fakeRunner([failed]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  const row = await within(await screen.findByRole('list', { name: 'Tests' }, RUN_WAIT)).findByRole('listitem', {}, RUN_WAIT)
  expect(row).toHaveAttribute('data-printed', 'true')
  expect(row.querySelector('.test-input')!.textContent).toBe('What it prints')
  expect(row.querySelector('.test-input')!.tagName).toBe('SPAN')
  expect(row.querySelector('.test-want code')!.textContent).toBe('1\n2\n3')
  expect(row.querySelector('.test-got code')!.textContent).toBe('nothing')
})

// Checks the cost of a miss sits by Run code, matches the challenge, and goes once there is nothing left to run.
test('the screen says what a miss costs before the code runs', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('tut-t1'), fakeRunner([t1Result([true, true, true])]))
  expect(screen.getByText('A miss costs 3 HP.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Run code' })).toHaveAccessibleDescription('A miss costs 3 HP.')
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await screen.findByRole('button', { name: 'Continue' }, RUN_WAIT)
  expect(screen.queryByText('A miss costs 3 HP.')).toBeNull()
})

// Checks the boss names its own, higher cost.
test('the boss says a miss costs 6 HP', () => {
  renderTyped(typedRoom('boss'), fakeRunner([]))
  expect(screen.getByText('A miss costs 6 HP.')).toBeInTheDocument()
})

// Checks a loop that never ended shows the friendly note and costs one hit.
test('a timeout shows the loop message and costs one hit', async () => {
  const user = userEvent.setup()
  const timeout: RoundResult = { status: 'timeout', tests: [], behavior: [], stdout: '', error: { name: 'Timeout', line: null, message: TIMEOUT_MESSAGE, plain: TIMEOUT_MESSAGE } }
  renderTyped(typedRoom('tut-t1'), fakeRunner([timeout]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  expect(await screen.findByText(new RegExp(`^${TIMEOUT_MESSAGE}`), { ignore: NOT_SHOWN }, RUN_WAIT)).toBeInTheDocument()
  await waitFor(() => expect(screen.getByText('HP 37 of 40')).toBeInTheDocument(), RUN_WAIT)
})

// Checks a Python error shows its real name and line, with the plain-words line under it.
test('a SyntaxError shows the name, the line and the plain line', async () => {
  const user = userEvent.setup()
  const error: RoundResult = {
    status: 'error',
    tests: [],
    behavior: [],
    stdout: '',
    error: { name: 'SyntaxError', line: 2, message: 'invalid syntax', plain: 'Python could not read line 2. Check for a missing colon or bracket.' },
  }
  renderTyped(typedRoom('tut-t1'), fakeRunner([error]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  expect(await screen.findByText('SyntaxError on line 2', { ignore: NOT_SHOWN }, RUN_WAIT)).toBeInTheDocument()
  expect(screen.getByText('Python could not read line 2. Check for a missing colon or bracket.', { ignore: NOT_SHOWN })).toBeInTheDocument()
})

// Checks a problem note (a Python error, a timeout or a blocked import) wears its own class, not a tip's, and never says Heads up, since the live region already read it out.
test.each(['error', 'timeout', 'blocked'] as const)('a round that ends in %s shows its note apart from the tips', async (status) => {
  const user = userEvent.setup()
  const result: RoundResult = { status, tests: [], behavior: [], stdout: '', error: { name: 'Problem', line: null, message: 'm', plain: 'The plain line.' } }
  renderTyped(typedRoom('tut-t1'), fakeRunner([result]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  const words = await screen.findByText(/^The plain line\./, { ignore: NOT_SHOWN }, RUN_WAIT)
  const note = words.closest('.note')!
  expect(note).toHaveClass('note-miss')
  expect(note).not.toHaveClass('note-info')
  expect(note).not.toHaveAttribute('role')
  expect(note).not.toHaveTextContent(/Heads up/)
})

// Checks the Tab tip shows while there is code to write and goes once the round is passed or the run is lost, keeping its line so Continue stays where Run code was.
test('the Tab tip goes once the round is passed or lost', async () => {
  const user = userEvent.setup()
  for (const [state, results, button] of [
    [typedRoom('tut-t1'), [t1Result([true, true, true])], 'Continue'],
    [typedRoom('elite', { hp: 1 }), [t1Result([false, false, false])], 'Continue'],
  ] as const) {
    const { unmount } = renderTypedWithUnmount(state, fakeRunner([...results]))
    expect(screen.getByText(EDITOR_TIP)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Run code' }))
    await screen.findByRole('button', { name: button }, RUN_WAIT)
    expect(screen.getByText(EDITOR_TIP)).not.toBeVisible()
    unmount()
  }
})

// Checks the full hint wears the same button as the hint beside it, on both difficulties.
test('the full hint button matches the hint button beside it', () => {
  for (const [state, beside] of [
    [typedRoom('elite', { difficulty: 'student' }), 'Syntax hint'],
    [walkRoom(['hydra-1'], { seen: [4] }), WALK_ME],
  ] as const) {
    const { unmount } = renderTypedWithUnmount(state, fakeRunner([]))
    expect(screen.getByRole('button', { name: beside })).toHaveAttribute('data-variant', 'plain')
    expect(screen.getByRole('button', { name: /^Full hint/ })).toHaveAttribute('data-variant', 'plain')
    unmount()
  }
})

// Checks a run that never answers shows the failed-to-load note, Try again restarts the runner, and no HP is lost.
test('a rejected run shows the failed-to-load note, Try again calls retry, and HP is unchanged', async () => {
  const user = userEvent.setup()
  const made: FakeRunner[] = []
  const state = typedRoom('tut-t1')
  // Makes a runner whose run rejects, and counts how many were made.
  const create = () => {
    const fake = fakeRunner([new Error('worker crashed')])
    made.push(fake)
    return fake.runner
  }
  const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })
  render(<App storage={memoryStorage()} initial={state} arena={arena} runner={create} editor="plain" />)
  const before = made.length
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  expect(await screen.findByText(/Python didn't load, so your code didn't run/, { ignore: NOT_SHOWN }, RUN_WAIT)).toBeInTheDocument()
  expect(screen.getByText('HP 40 of 40')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(made.length).toBe(before + 1))
  expect(screen.queryByText(/Python didn't load, so your code didn't run/, { ignore: NOT_SHOWN })).toBeNull()
})

// Checks the booting note shows while the runner loads, and goes once it is ready.
test('runner still loading shows Starting Python...', async () => {
  expect(BOOTING_NOTE).toBe('Starting Python...')
  const fake = fakeRunner([], { booted: false })
  renderTyped(typedRoom('tut-t1'), fake)
  expect(screen.getByText(BOOTING_NOTE)).toBeInTheDocument()
  await act(async () => fake.finishBoot())
  await waitFor(() => expect(screen.queryByText(BOOTING_NOTE)).toBeNull())
})

// Checks a later run that waits for the next fresh Python shows no booting note, which once flashed and pushed the editor down; the run row already says the code is running, and the wait costs nothing.
test('a later run waiting for a fresh Python shows no booting note', async () => {
  const user = userEvent.setup()
  let tell: (waiting: boolean) => void = () => undefined
  let answer: (result: RoundResult) => void = () => undefined
  const runner: PythonRunner = {
    ready: Promise.resolve(),
    run: () => new Promise<RoundResult>((resolve) => (answer = resolve)),
    dispose: () => undefined,
    // Keeps the screen's listener so the test can say when the round waits.
    onWaiting: (listener) => {
      tell = listener
      return () => (tell = () => undefined)
    },
  }
  renderTyped(typedRoom('tut-t1'), { runner, calls: [], finishBoot: () => undefined })
  await waitFor(() => expect(screen.queryByText(BOOTING_NOTE, { ignore: NOT_SHOWN })).toBeNull())
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  act(() => tell(true))
  expect(screen.queryByText(BOOTING_NOTE, { ignore: NOT_SHOWN })).toBeNull()
  expect(screen.getByText('Running your code...', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.getByText('HP 40 of 40')).toBeInTheDocument()
  act(() => tell(false))
  await act(async () => answer(t1Result([false, false, false])))
  await waitFor(() => expect(screen.getByText('HP 37 of 40')).toBeInTheDocument(), RUN_WAIT)
})

// Checks the speed bonus clock stops while a run waits for a fresh Python: 50 seconds of waiting and 40 of the player's own keep the bonus, while 70 of the player's own lose it.
test.each([
  ['keeps', 50_000, 40_000, true],
  ['loses', 0, 70_000, false],
])('a player %s the speed bonus by their own time, not the wait for Python', async (_name, wait, own, earned) => {
  const user = userEvent.setup()
  let now = 1_000_000
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  let tell: (waiting: boolean) => void = () => undefined
  let answer: (result: RoundResult) => void = () => undefined
  const runner: PythonRunner = {
    ready: Promise.resolve(),
    run: () => new Promise<RoundResult>((resolve) => (answer = resolve)),
    dispose: () => undefined,
    // Keeps the screen's listener so the test can say when the round waits.
    onWaiting: (listener) => {
      tell = listener
      return () => (tell = () => undefined)
    },
  }
  try {
    const state = typedRoom('elite')
    renderTyped(state, { runner, calls: [], finishBoot: () => undefined })
    await waitFor(() => expect(screen.queryByText(BOOTING_NOTE, { ignore: NOT_SHOWN })).toBeNull())
    for (let i = 0; i < state.typed!.challengeIds.length; i++) {
      now += own
      await user.click(screen.getByRole('button', { name: 'Run code' }))
      act(() => tell(true))
      now += wait
      act(() => tell(false))
      await act(async () => answer(t1Result([true, true, true])))
      const last = i === state.typed!.challengeIds.length - 1
      await user.click(await screen.findByRole('button', { name: last ? 'Continue' : 'Next challenge' }, RUN_WAIT))
    }
    const bonuses = await screen.findByText('+5 first try', {}, RUN_WAIT)
    expect(bonuses).toBeInTheDocument()
    expect(screen.queryAllByText('+5 speed bonus')).toHaveLength(earned ? 1 : 0)
  } finally {
    vi.restoreAllMocks()
  }
})

// Checks a double press of Run code sends one run.
test('pressing Run code twice runs once', async () => {
  const user = userEvent.setup()
  const fake = fakeRunner([t1Result([false, false, false])], { booted: false })
  renderTyped(typedRoom('tut-t1'), fake)
  const run = screen.getByRole('button', { name: 'Run code' })
  await user.click(run)
  await user.click(run)
  expect(fake.calls).toHaveLength(1)
})

// Checks the full hint says why it cannot be opened with 9 Bug Bounty.
test('Full hint with 9 Bug Bounty is disabled and says Needs 10 Bug Bounty', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('elite', { bounty: 9 }), fakeRunner([]))
  const full = screen.getByRole('button', { name: /^Full hint/ })
  expect(full).toHaveAttribute('aria-disabled', 'true')
  expect(full).toHaveTextContent('Needs 10 Bug Bounty')
  await user.click(full)
  expect(screen.getByText('Bug Bounty 9')).toBeInTheDocument()
})

// Checks the full hint opens and costs 10 Bug Bounty when there is enough.
test('Full hint with 25 Bug Bounty opens the hint and leaves 15', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('elite', { bounty: 25 }), fakeRunner([]))
  await user.click(screen.getByRole('button', { name: /^Full hint/ }))
  expect(screen.getByText('Bug Bounty 15')).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Full hint' })).toBeInTheDocument()
})

// Checks a Beginner run names the full hint as free, in the words the design gives it, with no price and nothing turned off.
test('the full hint reads Full hint (free on Beginner) on Beginner', () => {
  renderTyped(typedRoom('elite', { difficulty: 'beginner', bounty: 25 }), fakeRunner([]))
  expect(screen.getByRole('button', { name: 'Full hint (free on Beginner)' })).not.toHaveAttribute('aria-disabled')
  expect(screen.queryByText(/Bug Bounty\)/)).toBeNull()
})

// Checks the first day, a Beginner run, names its free full hint the same way.
test('the first day reads Full hint (free on Beginner)', () => {
  renderTyped(typedRoom('tut-t1'), fakeRunner([]))
  expect(screen.getByRole('button', { name: 'Full hint (free on Beginner)' })).toBeInTheDocument()
})

// Checks a Beginner run carried over from before the hint was free still names its price.
test('a Beginner run from before the hint was free reads Full hint (10 Bug Bounty)', () => {
  const state = typedRoom('elite', { difficulty: 'beginner', bounty: 25 })
  renderTyped({ ...state, run: { ...state.run!, fullHintCost: 10 } }, fakeRunner([]))
  expect(screen.getByRole('button', { name: 'Full hint (10 Bug Bounty)' })).toBeInTheDocument()
  expect(screen.queryByText(/free on Beginner/)).toBeNull()
})

// Checks Student still shows the full hint's price.
test('Student shows Full hint (10 Bug Bounty)', () => {
  renderTyped(typedRoom('elite', { difficulty: 'student', bounty: 25 }), fakeRunner([]))
  expect(screen.getByRole('button', { name: 'Full hint (10 Bug Bounty)' })).toBeInTheDocument()
})

// Checks a Beginner with no Bug Bounty can still open the full hint, which leaves the Bug Bounty as it was.
test('Beginner with 0 Bug Bounty can open the full hint', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('elite', { difficulty: 'beginner', bounty: 0 }), fakeRunner([]))
  const full = screen.getByRole('button', { name: 'Full hint (free on Beginner)' })
  expect(full).not.toHaveAttribute('aria-disabled')
  expect(full).not.toHaveTextContent('Needs')
  await user.click(full)
  expect(screen.getByRole('region', { name: 'Full hint' })).toBeInTheDocument()
  expect(screen.getByText('Bug Bounty 0')).toBeInTheDocument()
})

// Checks Beginner shows the syntax hint with no click, and Student shows a button for it.
test('Beginner shows the syntax hint without a click', () => {
  renderTyped(typedRoom('tut-t1', { difficulty: 'beginner' }), fakeRunner([]))
  expect(screen.getByRole('region', { name: 'Syntax hint' })).toHaveTextContent('Syntax hint: int() turns text like "7" into the number 7, so you can do math with it.')
  expect(screen.queryByRole('button', { name: 'Syntax hint' })).toBeNull()
})

// Checks Student opens the syntax hint on a press.
test('Student shows a Syntax hint button that opens the hint', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('elite', { difficulty: 'student' }), fakeRunner([]))
  await user.click(screen.getByRole('button', { name: 'Syntax hint' }))
  expect(screen.getByRole('region', { name: 'Syntax hint' })).toBeInTheDocument()
})

// Checks printed output longer than 20 lines shows the first 20 and says so.
test('21 lines of output show 20 and the note', async () => {
  const user = userEvent.setup()
  const lines = Array.from({ length: 21 }, (_, i) => `line ${i + 1}`)
  const result: RoundResult = { ...t1Result([false, false, false]), stdout: `${lines.join('\n')}\n` }
  renderTyped(typedRoom('tut-t1'), fakeRunner([result]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  const output = await screen.findByRole('region', { name: 'What your code printed' }, RUN_WAIT)
  expect(output).toHaveTextContent('line 20')
  expect(output).not.toHaveTextContent('line 21')
  expect(output).toHaveTextContent('Showing the first 20 lines')
})

// Checks the code keys show on a touch screen, a colon lands at the cursor and Tab adds four spaces.
test('code keys insert a colon at the cursor and Tab inserts four spaces', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener: () => {}, removeEventListener: () => {} }))
  const user = userEvent.setup()
  renderTyped(typedRoom('tut-t1'), fakeRunner([]))
  const box = editor()
  box.setSelectionRange(3, 3)
  const keys = screen.getByRole('group', { name: 'Code keys' })
  await user.click(within(keys).getByRole('button', { name: 'Colon' }))
  expect(box.value).toBe('def: add_bonus(text):\n    ')
  box.setSelectionRange(box.value.length, box.value.length)
  await user.click(within(keys).getByRole('button', { name: 'Tab' }))
  expect(box.value).toBe('def: add_bonus(text):\n        ')
})

// Returns the declarations of one rule in the typed screen's stylesheet, found by its exact selector, or an empty string when there is no such rule.
function typedRule(selector: string): string {
  const css = readFileSync('src/screens/typed/typed.css', 'utf8')
  const start = css.indexOf(`\n${selector} {`)
  return start === -1 ? '' : css.slice(start, css.indexOf('}', start))
}

// Checks that on a touch screen the run row and the code keys row are both direct children of the screen marked has-keys, the shape the phone layout's rules depend on.
test('on a touch screen the run row and the code keys sit in the screen that leaves room for the keys', () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener: () => {}, removeEventListener: () => {} }))
  renderTyped(typedRoom('boss'), fakeRunner([]))
  const row = screen.getByRole('button', { name: 'Run code' }).parentElement!
  expect(row).toHaveClass('run-row')
  expect(row.parentElement).toHaveClass('typed', 'has-keys')
  expect(screen.getByRole('group', { name: 'Code keys' }).parentElement).toBe(row.parentElement)
})

// Checks that without a touch screen there is no code keys row, the screen leaves no room for one, and it sets no --keyboard-inset even when the visual viewport looks like a keyboard is open.
test('with a mouse there are no code keys and no room kept for them', () => {
  fakeViewport(300)
  renderTyped(typedRoom('boss'), fakeRunner([]))
  expect(screen.queryByRole('group', { name: 'Code keys' })).toBeNull()
  const typedScreen = screen.getByRole('button', { name: 'Run code' }).closest('.typed') as HTMLElement
  expect(typedScreen).not.toHaveClass('has-keys')
  expect(typedScreen.style.getPropertyValue('--keyboard-inset')).toBe('')
  expect(typedScreen).not.toHaveAttribute('style')
})

// Checks the stylesheet keeps Run code clear of the fixed code keys row: the row has one set height, the screen keeps that much room under it and in scroll padding, and the run row sticks just above the row on a paper background.
test('the typed stylesheet keeps the run row above the code keys row', () => {
  expect(typedRule(':root')).toContain('--code-keys-height:')
  expect(typedRule('.code-keys')).toContain('height: var(--code-keys-height);')
  expect(typedRule('.typed.has-keys')).toContain('padding-bottom: calc(var(--code-keys-height)')
  expect(typedRule('html:has(.typed.has-keys)')).toContain('scroll-padding-bottom: calc(var(--code-keys-height)')
  const run = typedRule('.typed.has-keys .run-row')
  expect(run).toContain('position: sticky;')
  expect(run).toContain('bottom: calc(var(--code-keys-height) + var(--keyboard-inset, 0px));')
  expect(run).toContain('background: var(--paper);')
})

// Makes a stand-in for the browser's visual viewport whose visible height leaves room for an on-screen keyboard of the given height, and lets a test change that height as a keyboard opens or closes.
function fakeViewport(keyboard: number): { open(height: number): void } {
  const viewport = new EventTarget() as EventTarget & { height: number; width: number; offsetTop: number; offsetLeft: number; scale: number }
  Object.assign(viewport, { height: window.innerHeight - keyboard, width: window.innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 })
  vi.stubGlobal('visualViewport', viewport)
  return {
    // Opens a keyboard of this height (0 closes it) and fires the resize a real keyboard fires.
    open(height: number) {
      act(() => {
        viewport.height = window.innerHeight - height
        viewport.dispatchEvent(new Event('resize'))
      })
    },
  }
}

// Checks Run code rises with the code keys when an on-screen keyboard opens: the screen carries the keyboard's height for both rows, and the stylesheet lifts the sticky run row and the fixed keys row by it.
test('runCodeRisesWithKeyboard', () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener: () => {}, removeEventListener: () => {} }))
  const keyboard = fakeViewport(300)
  renderTyped(typedRoom('boss'), fakeRunner([]))
  const typedScreen = screen.getByRole('button', { name: 'Run code' }).closest('.typed') as HTMLElement
  expect(typedScreen.style.getPropertyValue('--keyboard-inset')).toBe('300px')
  keyboard.open(0)
  expect(typedScreen.style.getPropertyValue('--keyboard-inset')).toBe('0px')
  keyboard.open(250)
  expect(typedScreen.style.getPropertyValue('--keyboard-inset')).toBe('250px')
  expect(typedRule('.typed.has-keys .run-row')).toContain('bottom: calc(var(--code-keys-height) + var(--keyboard-inset, 0px));')
  expect(typedRule('.code-keys')).toContain('bottom: var(--keyboard-inset, 0px);')
  expect(screen.getByRole('group', { name: 'Code keys' }).style.bottom).toBe('')
})

// Checks Tab in the plain editor indents, and Escape then Tab moves on to the next control.
test('Tab indents in the editor, and Escape then Tab leaves it', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('tut-t1'), fakeRunner([]))
  const box = editor()
  box.focus()
  box.setSelectionRange(box.value.length, box.value.length)
  await user.keyboard('{Tab}')
  expect(box.value).toBe('def add_bonus(text):\n        ')
  expect(box).toHaveFocus()
  await user.keyboard('{Escape}{Tab}')
  expect(box).not.toHaveFocus()
  expect(screen.getByText('In the editor, Tab indents. Press Escape, then Tab, to move on.')).toBeInTheDocument()
})

/** hydra-2's why line for a bites that copies bite's code. */
const HYDRA_WHY = 'Copying the same code into two places is how spaghetti starts. Call bite() instead.'

// Makes a hydra-2 result whose values all pass and whose callsFunction row has the given verdict and why line.
function hydra2Result(passed: boolean, why?: string): RoundResult {
  return {
    status: passed ? 'passed' : 'failed',
    tests: [{ label: 'bites([3])', passed: true, expected: '6', got: '6' }],
    behavior: [{ kind: 'callsFunction', passed, ...(why === undefined ? {} : { why }) }],
    stdout: '',
  }
}

// Checks a failed behavior row shows its why line under the rule.
test('a failed behavior row with a why line shows it', () => {
  render(<TestList result={hydra2Result(false, HYDRA_WHY)} challenge={PYTHON_CHALLENGES['hydra-2']} shown={2} />)
  const row = within(screen.getByRole('list', { name: 'Tests' })).getAllByRole('listitem')[1]
  expect(row).toHaveTextContent(`Didn't pass bites() calls bite() ${HYDRA_WHY}`)
  expect(within(row).getByText(HYDRA_WHY)).toHaveClass('test-why')
})

// Checks a failed behavior row with no why line shows only the rule, and a passed row holds its why line back.
test('a behavior row without a why line, or one that passed, shows nothing extra', () => {
  const { unmount } = render(<TestList result={hydra2Result(false)} challenge={PYTHON_CHALLENGES['hydra-2']} shown={2} />)
  let row = within(screen.getByRole('list', { name: 'Tests' })).getAllByRole('listitem')[1]
  expect(row).toHaveTextContent(/^Didn't pass bites\(\) calls bite\(\)$/)
  expect(row.querySelector('.test-why')).toBeNull()
  unmount()
  render(<TestList result={hydra2Result(true, HYDRA_WHY)} challenge={PYTHON_CHALLENGES['hydra-2']} shown={2} />)
  row = within(screen.getByRole('list', { name: 'Tests' })).getAllByRole('listitem')[1]
  expect(row).toHaveTextContent(/^Passed bites\(\) calls bite\(\)$/)
  expect(screen.queryByText(HYDRA_WHY)).toBeNull()
})

/** The Memory Leak's room on floor 3, with its three challenges. */
const LEAK_ROOM: Room = { id: 'f3-boss', kind: 'boss', bugId: 'memoryLeak', next: [], challengeIds: ['leak-1', 'leak-2', 'leak-3'] }

// Builds a game standing in the Memory Leak's room, at full HP unless given less.
function leakRoom(hp?: number): GameState {
  const base = typedRoom('boss', { hp })
  const typed = startTypedFight(LEAK_ROOM, { hp: base.run!.hp, maxHp: base.run!.maxHp }, 0)
  return { ...base, roomId: LEAK_ROOM.id, typed }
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

// Returns the water line's level on the leak's sketch.
function waterLevel(): string | null {
  return document.querySelector('.leak-sketch')?.getAttribute('data-level') ?? null
}

// Checks the leak's room shows its sketch with the water at the floor and says by Run code that a miss costs 4 and each miss adds 1, before anything has missed.
test('the Memory Leak room shows its water line and the rising cost before the first miss', async () => {
  renderTyped(leakRoom(), fakeRunner([]))
  expect(screen.getByRole('heading', { level: 1, name: 'Memory Leak' })).toBeInTheDocument()
  await waitFor(() => expect(waterLevel()).toBe('0'))
  expect(document.querySelector('.leak-sketch')).toHaveAttribute('aria-hidden', 'true')
  expect(screen.getByText('A miss costs 4 HP, and each miss adds 1 HP to the next one.')).toBeInTheDocument()
  expect(screen.queryByText(/The leak rises/, { ignore: NOT_SHOWN })).toBeNull()
})

// Checks each miss in the leak's room costs the rising amount, raises the water a level, and says the next cost beside the test list and to screen readers.
test('each leak miss raises the water and says the next miss costs more', async () => {
  const user = userEvent.setup()
  renderTyped(leakRoom(), fakeRunner([leakMiss(), leakMiss()]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent('The leak rises: the next miss costs 5.'), RUN_WAIT)
  await waitFor(() => expect(screen.getByText('HP 36 of 40')).toBeInTheDocument(), RUN_WAIT)
  const line = screen.getByText('The leak rises: the next miss costs 5', { ignore: NOT_SHOWN })
  expect(line.closest('.leak')!.nextElementSibling).toHaveClass('results')
  expect(within(line.closest('.leak')!.nextElementSibling as HTMLElement).getByRole('list', { name: 'Tests' })).toBeInTheDocument()
  expect(waterLevel()).toBe('1')
  expect(screen.getByText('A miss costs 5 HP, and each miss adds 1 HP to the next one.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(screen.getByText('HP 31 of 40')).toBeInTheDocument(), RUN_WAIT)
  expect(screen.getByText('The leak rises: the next miss costs 6', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(waterLevel()).toBe('2')
})

// Checks a miss that loses the leak's fight says how the round went and that the run is over, with no next miss cost, since there is no next miss.
test('a leak miss that loses the fight says nothing of the next miss', async () => {
  const user = userEvent.setup()
  renderTyped(leakRoom(4), fakeRunner([leakMiss()]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent(/tests passed\. That miss took your last HP, so this run is over\.$/), RUN_WAIT)
  expect(screen.getByTestId('live-region')).not.toHaveTextContent(/The leak rises/)
})

// Checks a timeout in the leak's room says the HP it really took when that was less than its cost: after one miss at 8 HP the next costs 5 with 4 left, so the warning by Run code replaces the rise sentence and the timeout says 4 HP.
test('a leak timeout that takes the last HP says the HP it really took', async () => {
  const user = userEvent.setup()
  const timeout: RoundResult = { status: 'timeout', tests: [], behavior: [], stdout: '', error: { name: 'Timeout', line: null, message: TIMEOUT_MESSAGE, plain: TIMEOUT_MESSAGE } }
  renderTyped(leakRoom(8), fakeRunner([leakMiss(), timeout]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(screen.getByText('HP 4 of 40')).toBeInTheDocument(), RUN_WAIT)
  expect(screen.getByText('A miss costs 5 HP, and you have 4 left.')).toBeInTheDocument()
  expect(screen.queryByText(/each miss adds/)).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  expect(await screen.findByText(`${TIMEOUT_MESSAGE} That counts as a miss: 4 HP.`, { ignore: NOT_SHOWN }, RUN_WAIT)).toBeInTheDocument()
  expect(screen.queryByText(`${TIMEOUT_MESSAGE} That counts as a miss: 5 HP.`, { ignore: NOT_SHOWN })).toBeNull()
})

// Checks that in the leak's room, with HP equal to the next miss's cost, the last HP warning takes the place of the rise sentence.
test('at HP equal to the leak cost the warning replaces the rise sentence', async () => {
  const user = userEvent.setup()
  renderTyped(leakRoom(9), fakeRunner([leakMiss()]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(screen.getByText('HP 5 of 40')).toBeInTheDocument(), RUN_WAIT)
  expect(screen.getByText('A miss costs 5 HP, and you have 5 left.')).toBeInTheDocument()
  expect(screen.queryByText(/each miss adds/)).toBeNull()
})

// Checks the spoken summary counts tests, the word the count above the dots uses, for a round that missed some and one that passed them all.
test('the spoken summary counts tests, as Tests to pass does', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('tut-t1'), fakeRunner([t1Result([true, false, false]), t1Result([true, true, true])]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent('1 of 3 tests passed.'), RUN_WAIT)
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent('Every test passed.'), RUN_WAIT)
  expect(screen.getByTestId('live-region')).not.toHaveTextContent(/check/)
})

// Checks the water only moves by a transition on transform, which the global reduced motion rule turns off, so with reduced motion the line simply stands at its new level.
test('the leak water line has no animation of its own and stills under reduced motion', () => {
  const css = readFileSync('src/screens/typed/typed.css', 'utf8')
  const rule = css.match(/\.leak-water \{[^}]*\}/)?.[0] ?? ''
  expect(rule).toMatch(/transition: transform/)
  expect(rule).not.toMatch(/animation/)
  const global = readFileSync('src/ui/global.css', 'utf8')
  expect(global).toMatch(/:root\[data-motion='reduced'\] \*,[^}]*transition-property: opacity, color, background-color, border-color !important;/)
})

// Checks no other typed room shows the leak's sketch or its rising line, and the Logic Bomb's miss cost stays flat.
test('only the Memory Leak shows the leak', async () => {
  const user = userEvent.setup()
  const bomb = PYTHON_CHALLENGES['bomb-1']
  const miss: RoundResult = {
    status: 'failed',
    tests: bomb.valueTests.map((_, i) => ({ label: `test ${i + 1}`, passed: i !== 0, expected: '1', got: '2' })),
    behavior: bomb.behaviorChecks.map((b) => ({ kind: b.kind, passed: true })),
    stdout: '',
  }
  renderTyped(typedRoom('boss'), fakeRunner([miss]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(screen.getByText('HP 34 of 40')).toBeInTheDocument(), RUN_WAIT)
  expect(document.querySelector('.leak-sketch')).toBeNull()
  expect(screen.queryByText(/The leak rises/)).toBeNull()
  expect(screen.getByText('A miss costs 6 HP.')).toBeInTheDocument()
})

// Builds a game standing in a shuffled run's typed room of the given challenges, with the save's proved tiers (the first day's by default) and walkthroughs seen.
function walkRoom(challengeIds: string[], opts: { difficulty?: 'beginner' | 'student'; bugId?: AnyBugId; proved?: number[]; seen?: number[] } = {}): GameState {
  const base = typedRoom('boss', { difficulty: opts.difficulty ?? 'beginner' })
  const room: Room = { id: 'f2-boss', kind: 'boss', bugId: opts.bugId ?? 'spaghettiHydra', next: [], challengeIds }
  const typed = startTypedFight(room, { hp: base.run!.hp, maxHp: base.run!.maxHp }, 0)
  const save = { ...base.save, provedTiers: opts.proved ?? [1, 2, 3], walkthroughsSeen: opts.seen ?? [] }
  return { ...base, save, roomId: room.id, typed }
}

// Returns the walkthrough panel, or null when it is shut.
function walkPanel(): HTMLElement | null {
  return screen.queryByRole('complementary', { name: 'Walkthrough' })
}

// Reads the walkthroughs the stored save remembers.
function seenInSave(storage: Storage): number[] | undefined {
  const raw = storage.getItem('debug-dungeon:save:v2')
  return raw === null ? undefined : (JSON.parse(raw) as { walkthroughsSeen?: number[] }).walkthroughsSeen
}

// Checks a Beginner past the first day meets an untaught tier 4 round with its walkthrough open under the header, focus left where the screen put it, and the tier remembered.
test('an untaught tier opens its walkthrough by itself on Beginner without taking focus', async () => {
  const storage = renderTyped(walkRoom(['hydra-1']), fakeRunner([]))
  const panel = walkPanel()!
  expect(within(panel).getByRole('heading', { level: 2, name: 'Walkthrough: Lists' })).not.toHaveFocus()
  expect(panel.contains(document.activeElement)).toBe(false)
  const header = document.querySelector('.typed-header')!
  const challenge = screen.getByRole('heading', { level: 2, name: 'Challenge 1 of 1' })
  expect(header.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(panel.compareDocumentPosition(challenge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await waitFor(() => expect(seenInSave(storage)).toEqual([4]))
})

// Checks Student has neither the panel nor the button, even on a tier it has never seen.
test('Student has no walkthrough and no Walk me through it', () => {
  renderTyped(walkRoom(['hydra-1'], { difficulty: 'student' }), fakeRunner([]))
  expect(walkPanel()).toBeNull()
  expect(screen.queryByRole('button', { name: WALK_ME })).toBeNull()
})

// Checks the first day, though it runs on Beginner, has neither the panel nor the button, since walkthroughs start after it.
test('the first day has no walkthrough and no Walk me through it', () => {
  renderTyped(typedRoom('tut-t1'), fakeRunner([]))
  expect(walkPanel()).toBeNull()
  expect(screen.queryByRole('button', { name: WALK_ME })).toBeNull()
})

// Checks a taught tier stays shut behind a plain Walk me through it among the hints, which opens the round's tier with focus on its heading, and Got it puts it away with focus back on the button.
test('Walk me through it opens a taught tier with focus on the heading, and Got it hands focus back', async () => {
  const user = userEvent.setup()
  renderTyped(walkRoom(['hydra-1'], { seen: [4] }), fakeRunner([]))
  expect(walkPanel()).toBeNull()
  const walk = screen.getByRole('button', { name: WALK_ME })
  expect(walk).toHaveAttribute('data-variant', 'plain')
  expect(walk.closest('.hints')).not.toBeNull()
  await user.click(walk)
  expect(within(walkPanel()!).getByRole('heading', { name: 'Walkthrough: Lists' })).toHaveFocus()
  await user.click(within(walkPanel()!).getByRole('button', { name: 'Got it' }))
  expect(walkPanel()).toBeNull()
  expect(walk).toHaveFocus()
})

// Checks a second press of Walk me through it while the panel shows takes focus back to its heading.
test('pressing Walk me through it again moves focus to the heading again', async () => {
  const user = userEvent.setup()
  renderTyped(walkRoom(['hydra-1'], { seen: [4] }), fakeRunner([]))
  const walk = screen.getByRole('button', { name: WALK_ME })
  await user.click(walk)
  const heading = () => within(walkPanel()!).getByRole('heading', { name: 'Walkthrough: Lists' })
  expect(heading()).toHaveFocus()
  await user.click(within(walkPanel()!).getByRole('button', { name: 'Next' }))
  await user.click(walk)
  expect(heading()).toHaveFocus()
})

// Checks Got it on the first head's Lists doesn't keep the second head's untaught Functions shut: the new round opens it by itself.
test('a new round with an untaught tier opens its walkthrough even after Got it', async () => {
  const user = userEvent.setup()
  const storage = renderTyped(walkRoom(['hydra-1', 'hydra-2']), fakeRunner([passedRows('hydra-1')]))
  await user.click(within(walkPanel()!).getByRole('button', { name: 'Got it' }))
  expect(walkPanel()).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await user.click(await screen.findByRole('button', { name: 'Next challenge' }, RUN_WAIT))
  expect(within(walkPanel()!).getByRole('heading', { name: 'Walkthrough: Functions' })).not.toHaveFocus()
  await waitFor(() => expect(seenInSave(storage)).toEqual([4, 5]))
})

// Checks a round whose tier is already taught leaves the panel as the player left it: open on the earlier tier, or shut.
test('a new round with a taught tier leaves the panel as it was', async () => {
  const user = userEvent.setup()
  renderTyped(walkRoom(['hydra-1', 'hydra-2'], { seen: [5] }), fakeRunner([passedRows('hydra-1')]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await user.click(await screen.findByRole('button', { name: 'Next challenge' }, RUN_WAIT))
  expect(within(walkPanel()!).getByRole('heading', { name: 'Walkthrough: Lists' })).toBeInTheDocument()
})

// Checks the Memory Leak opens Deeper at its first round's part (with blocks) and remembers tier 7, its second round leaves it shut after Got it, and the button opens at the second round's part (comprehensions).
test('the Memory Leak counts every part as tier 7 and its button opens at each round part', async () => {
  const user = userEvent.setup()
  const storage = renderTyped(walkRoom(['leak-1', 'leak-2'], { bugId: 'memoryLeak' }), fakeRunner([passedRows('leak-1')]))
  expect(within(walkPanel()!).getByRole('tab', { name: 'with blocks' })).toHaveAttribute('aria-selected', 'true')
  await waitFor(() => expect(seenInSave(storage)).toEqual([7]))
  await user.click(within(walkPanel()!).getByRole('button', { name: 'Got it' }))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await user.click(await screen.findByRole('button', { name: 'Next challenge' }, RUN_WAIT))
  expect(screen.getByRole('heading', { level: 2, name: 'Challenge 2 of 2' })).toBeInTheDocument()
  expect(walkPanel()).toBeNull()
  await user.click(screen.getByRole('button', { name: WALK_ME }))
  expect(within(walkPanel()!).getByRole('tab', { name: 'Comprehensions' })).toHaveAttribute('aria-selected', 'true')
  expect(seenInSave(storage)).toEqual([7])
})

// Checks a player who skipped the first day meets Basics first, which leads on to the round's own tier, and both are remembered.
test('with no Basics the round opens Basics first and leads on to its own tier', async () => {
  const user = userEvent.setup()
  const storage = renderTyped(walkRoom(['hydra-1'], { proved: [] }), fakeRunner([]))
  expect(within(walkPanel()!).getByRole('heading', { name: 'Walkthrough: Basics' })).toBeInTheDocument()
  await waitFor(() => expect(seenInSave(storage)).toEqual([1]))
  while (within(walkPanel()!).queryByRole('button', { name: 'Next' })) await user.click(within(walkPanel()!).getByRole('button', { name: 'Next' }))
  await user.click(within(walkPanel()!).getByRole('button', { name: 'On to Lists' }))
  expect(within(walkPanel()!).getByRole('heading', { name: 'Walkthrough: Lists' })).toHaveFocus()
  await waitFor(() => expect(seenInSave(storage)).toEqual([1, 4]))
})

// Checks the Other walkthroughs row offers every tier up to the round's own and no higher.
test('the Other walkthroughs row stops at the round tier', () => {
  renderTyped(walkRoom(['hydra-1']), fakeRunner([]))
  const row = within(walkPanel()!).getByRole('group', { name: 'Other walkthroughs' })
  expect(within(row).getAllByRole('button').map((b) => b.textContent)).toEqual(['Basics', 'Decisions', 'Loops'])
})

// Checks a Beginner who opens a walkthrough and then passes still earns the no-hints bonus on the bug report.
test('opening a walkthrough keeps the no-hints bonus', async () => {
  const user = userEvent.setup()
  const passed: RoundResult = { status: 'passed', tests: [{ label: 'output', passed: true, expected: '1\n2', got: '1\n2' }], behavior: [], stdout: '1\n2\n' }
  renderTyped(typedRoom('elite', { difficulty: 'beginner' }), fakeRunner([passed]))
  await user.click(screen.getByRole('button', { name: WALK_ME }))
  await user.click(within(walkPanel()!).getByRole('button', { name: 'Next' }))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await user.click(await screen.findByRole('button', { name: 'Continue' }, RUN_WAIT))
  expect(screen.getByRole('heading', { level: 2, name: 'What it did' })).toBeInTheDocument()
  expect(screen.getByText('+5 no hints')).toBeInTheDocument()
})

/** Where the results sit in the fake page: well under the first screen, or already in view. */
const BELOW_FOLD = 2000
const IN_VIEW = 120

/** How far above the results the run row starts in the fake page. */
const RUN_ROW_ABOVE = 70

// Makes the results block report its top and height at the given place on the page, with the run row just above it, and records every scroll asked of it, which brings the block into view as a real page would; jsdom lays nothing out and has no scrollIntoView of its own.
function placeResults(top: number, height = 200): ReturnType<typeof vi.fn> {
  let at = top
  const scrolled = vi.fn(() => {
    at = IN_VIEW
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const y = this.classList.contains('results') ? at : this.classList.contains('run-row') ? at - RUN_ROW_ABOVE : 0
    return { x: 0, y, top: y, left: 0, right: 300, bottom: y + height, width: 300, height, toJSON: () => ({}) } as DOMRect
  })
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: scrolled, configurable: true, writable: true })
  return scrolled
}

// Checks that when a run's results land under the first screen, the page brings them into view as they start to tick in, and focus stays on Run code.
test('a run whose results land off screen brings them into view without moving focus', async () => {
  const user = userEvent.setup()
  const scrolled = placeResults(BELOW_FOLD)
  try {
    renderTyped(typedRoom('tut-t1'), fakeRunner([t1Result([true, false, false])]))
    const run = screen.getByRole('button', { name: 'Run code' })
    await user.click(run)
    await waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1), RUN_WAIT)
    expect(scrolled.mock.contexts[0]).toHaveClass('results')
    expect(scrolled.mock.calls[0][0]).toMatchObject({ block: 'start' })
    await waitFor(() => expect(screen.getByText('HP 37 of 40')).toBeInTheDocument(), RUN_WAIT)
    expect(run).toHaveFocus()
    expect(scrolled).toHaveBeenCalledTimes(1)
  } finally {
    vi.restoreAllMocks()
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView
  }
})

// Checks results that already show on the first screen are left where they are, so a laptop page never jumps.
test('a run whose results already show leaves the page where it is', async () => {
  const user = userEvent.setup()
  const scrolled = placeResults(IN_VIEW)
  try {
    renderTyped(typedRoom('tut-t1'), fakeRunner([t1Result([true, false, false])]))
    await user.click(screen.getByRole('button', { name: 'Run code' }))
    await waitFor(() => expect(screen.getByText('HP 37 of 40')).toBeInTheDocument(), RUN_WAIT)
    expect(scrolled).not.toHaveBeenCalled()
  } finally {
    vi.restoreAllMocks()
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView
  }
})

/** Where results start on a laptop: high enough to count as in view, but with too little room under them for a whole list. */
const LOW_IN_VIEW = 500

// Checks that when a list starts in view but ends under the screen, as on a laptop, the page moves just enough to show all of it once it has ticked in, after a miss and after a pass, with focus left where it was.
test.each([
  ['a miss', [true, false, false], 'HP 37 of 40', 'Run code'],
  ['a pass', [true, true, true], 'Continue', 'Continue'],
] as const)('%s whose list ends under the screen brings the whole list into view', async (_, passed, done, button) => {
  const user = userEvent.setup()
  const scrolled = placeResults(LOW_IN_VIEW, 400)
  try {
    renderTyped(typedRoom('tut-t1'), fakeRunner([t1Result([...passed])]))
    await user.click(screen.getByRole('button', { name: 'Run code' }))
    await waitFor(() => expect(screen.getByText(done)).toBeInTheDocument(), RUN_WAIT)
    await waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1))
    expect(scrolled.mock.contexts[0]).toHaveClass('results')
    expect(scrolled.mock.calls[0]).toMatchObject([{ block: 'nearest' }])
    expect(screen.getByRole('button', { name: button })).toHaveFocus()
  } finally {
    vi.restoreAllMocks()
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView
  }
})

// Checks a miss brings its results into view even when they can't show together with Run code, as in a first-day room where the duck's gift note sits above the tests, since the player needs to see what went wrong first.
test('a miss too tall to show beside Run code still brings its results into view', async () => {
  const user = userEvent.setup()
  const scrolled = placeResults(LOW_IN_VIEW, window.innerHeight - RUN_ROW_ABOVE / 2)
  try {
    renderTyped(typedRoom('tut-t1'), fakeRunner([t1Result([true, false, false])]))
    await user.click(screen.getByRole('button', { name: 'Run code' }))
    await waitFor(() => expect(screen.getByText('HP 37 of 40')).toBeInTheDocument(), RUN_WAIT)
    await waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1))
    expect(scrolled.mock.calls[0]).toMatchObject([{ block: 'nearest' }])
  } finally {
    vi.restoreAllMocks()
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView
  }
})

// Checks a list too tall to show together with the run row leaves the page where it is, so Continue is never pushed off the top.
test('a list too tall to show beside Continue leaves the page where it is', async () => {
  const user = userEvent.setup()
  const scrolled = placeResults(LOW_IN_VIEW, window.innerHeight)
  try {
    renderTyped(typedRoom('tut-t1'), fakeRunner([t1Result([true, true, true])]))
    await user.click(screen.getByRole('button', { name: 'Run code' }))
    expect(await screen.findByRole('button', { name: 'Continue' }, RUN_WAIT)).toHaveFocus()
    expect(scrolled).not.toHaveBeenCalled()
  } finally {
    vi.restoreAllMocks()
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView
  }
})

/** The quiet button at the top of a walkthrough that opened by itself. */
const SKIP = 'Skip to the challenge'

// Checks a walkthrough that opened by itself offers Skip to the challenge as its first stop, which leaves the panel open and moves focus to the challenge heading.
test('a walkthrough that opened by itself offers Skip to the challenge', async () => {
  const user = userEvent.setup()
  renderTyped(walkRoom(['hydra-1']), fakeRunner([]))
  const panel = walkPanel()!
  const skip = within(panel).getByRole('button', { name: SKIP })
  expect(skip).toHaveAttribute('data-variant', 'quiet')
  expect(within(panel).getAllByRole('button')[0]).toBe(skip)
  await user.click(skip)
  expect(screen.getByRole('heading', { level: 2, name: 'Challenge 1 of 1' })).toHaveFocus()
  expect(walkPanel()).not.toBeNull()
})

// Checks a walkthrough the player opened with Walk me through it has no Skip, since they asked for it.
test('a walkthrough opened with Walk me through it has no Skip', async () => {
  const user = userEvent.setup()
  renderTyped(walkRoom(['hydra-1'], { seen: [4] }), fakeRunner([]))
  await user.click(screen.getByRole('button', { name: WALK_ME }))
  expect(within(walkPanel()!).queryByRole('button', { name: SKIP })).toBeNull()
})

/** What the run row says once a miss has taken the last HP. */
const LAST_HP = 'That miss took your last HP, so this run is over.'

// Checks a miss that takes the last HP keeps the typed screen on its result: the tests that didn't pass, HP 0, a line saying the run is over and Continue in place of Run code; Continue then shows the run end, which names the bug.
test('a losing miss shows its result and why before the run end', async () => {
  const user = userEvent.setup()
  const state = typedRoom('elite', { hp: 1 })
  const bug = TYPED_BUGS[state.floor!.rooms.find((r) => r.id === state.roomId)!.bugId as keyof typeof TYPED_BUGS].name
  renderTyped(state, fakeRunner([t1Result([true, false, false])]))
  const run = screen.getByRole('button', { name: 'Run code' })
  await user.click(run)
  const cont = await screen.findByRole('button', { name: 'Continue' }, RUN_WAIT)
  expect(cont).toHaveAttribute('data-variant', 'accent')
  expect(cont).toHaveFocus()
  expect(screen.queryByRole('button', { name: 'Run code' })).toBeNull()
  expect(screen.getByText(LAST_HP)).toBeInTheDocument()
  expect(screen.getByText('HP 0 of 40', { ignore: NOT_SHOWN })).toBeInTheDocument()
  const rows = within(screen.getByRole('list', { name: 'Tests' })).getAllByRole('listitem')
  expect(rows[1]).toHaveTextContent("Didn't pass")
  expect(screen.queryByRole('heading', { level: 1, name: 'Run over' })).toBeNull()
  await user.click(cont)
  expect(await screen.findByRole('heading', { level: 1, name: 'Run over' })).toBeInTheDocument()
  expect(screen.getByText(`The ${bug} got you this time.`)).toBeInTheDocument()
})

// Checks a screen reader hears that the run is over: the round's spoken summary ends with the last HP line, and Continue, which takes Run code's place and keeps focus, is described by that line.
test('a losing miss says the run is over aloud and describes Continue with it', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('elite', { hp: 1 }), fakeRunner([t1Result([true, false, false])]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  const cont = await screen.findByRole('button', { name: 'Continue' }, RUN_WAIT)
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent(new RegExp(`${LAST_HP}$`)), RUN_WAIT)
  expect(cont).toHaveAccessibleDescription(LAST_HP)
})

// Checks the lost round offers no hint it would refuse: Syntax hint and Full hint go, since nothing more can be played, while Walk me through it stays on Beginner, where it still teaches.
test('a lost round shows no hint buttons', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('elite', { hp: 1 }), fakeRunner([t1Result([true, false, false])]))
  expect(screen.getByRole('button', { name: 'Syntax hint' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /^Full hint/ })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await screen.findByRole('button', { name: 'Continue' }, RUN_WAIT)
  expect(screen.queryByRole('button', { name: 'Syntax hint' })).toBeNull()
  expect(screen.queryByRole('button', { name: /^Full hint/ })).toBeNull()
})

// Checks the dots beside Tests to pass are drawn in ink, not the damage red, so they don't read as lives.
test('the dots beside Tests to pass are ink, not damage red', () => {
  const dot = typedRule('.check-mark')
  expect(dot).toContain('background: var(--ink);')
  expect(dot).not.toContain('var(--damage)')
})

// Checks a passed test's strip uses the pass green, since the heal blue means a bug heals in fights.
test('a passed test row is marked in the pass green', () => {
  expect(typedRule(".test-row[data-passed='true']")).toContain('border-left-color: var(--pass);')
})

// Checks that on a phone each test row lays out the same way: a grid with the verdict first and Expected and Got on lines of their own with a fixed label column.
test('on a phone the test rows are a grid with a fixed label column', () => {
  const css = readFileSync('src/screens/typed/typed.css', 'utf8')
  const start = css.indexOf('@media (max-width: 47.99rem) {\n  .test-row {')
  expect(start).toBeGreaterThan(-1)
  const block = css.slice(start, css.indexOf('\n}\n', start))
  expect(block).toMatch(/\.test-row \{[^}]*display: grid;/)
  expect(block).toMatch(/\.test-want,\s*\.test-got \{[^}]*display: grid;[^}]*grid-template-columns:/)
})

// Checks a printed round that misses a line says which line, in words, and marks the line that differs.
test('a printed failure names the first line that differs or is missing', async () => {
  const user = userEvent.setup()
  const missing: RoundResult = { status: 'failed', tests: [{ label: 'output', passed: false, expected: '1\n2\n3\n4\n5', got: '1\n2\n3\n4' }], behavior: [], stdout: '1\n2\n3\n4\n' }
  const differs: RoundResult = { status: 'failed', tests: [{ label: 'output', passed: false, expected: '1\n2\n3', got: '1\n7\n3' }], behavior: [], stdout: '1\n7\n3\n' }
  renderTyped(typedRoom('elite'), fakeRunner([missing, differs]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  const row = await within(await screen.findByRole('list', { name: 'Tests' }, RUN_WAIT)).findByRole('listitem', {}, RUN_WAIT)
  expect(row).toHaveTextContent('Line 5 is missing.')
  expect(row.querySelector('.test-got code')!.textContent).toBe('1\n2\n3\n4')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Run code' })).not.toHaveAttribute('aria-disabled'), RUN_WAIT)
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(screen.getByRole('list', { name: 'Tests' })).toHaveTextContent('Line 2 is different.'), RUN_WAIT)
  const again = within(screen.getByRole('list', { name: 'Tests' })).getByRole('listitem')
  expect(again.querySelector('.test-got code')!.textContent).toBe('1\n7\n3')
  expect(again.querySelector('.test-line-off')!.textContent).toBe('7')
})

// Checks a value test that fails says nothing about lines, since it has none.
test('a failed value test has no line words', async () => {
  const user = userEvent.setup()
  renderTyped(typedRoom('tut-t1'), fakeRunner([t1Result([true, false, false])]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  const list = await screen.findByRole('list', { name: 'Tests' }, RUN_WAIT)
  await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3), RUN_WAIT)
  expect(list).not.toHaveTextContent(/Line \d/)
})

// Checks a loop that never ended says what the miss cost, since the HP number sits far above.
test('a timeout says it counts as a miss and what it cost', async () => {
  const user = userEvent.setup()
  const timeout: RoundResult = { status: 'timeout', tests: [], behavior: [], stdout: '', error: { name: 'Timeout', line: null, message: TIMEOUT_MESSAGE, plain: TIMEOUT_MESSAGE } }
  renderTyped(typedRoom('tut-t1'), fakeRunner([timeout]))
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  expect(await screen.findByText(`${TIMEOUT_MESSAGE} That counts as a miss: 3 HP.`, { ignore: NOT_SHOWN }, RUN_WAIT)).toBeInTheDocument()
})

// Checks the cost line warns when one more miss would end the run, and Run code is described by it.
test('the cost line warns when a miss would take the last HP', () => {
  renderTyped(typedRoom('tut-t1', { hp: 3 }), fakeRunner([]))
  expect(screen.getByText('A miss costs 3 HP, and you have 3 left.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Run code' })).toHaveAccessibleDescription('A miss costs 3 HP, and you have 3 left.')
})

// Checks the warning stays away while a miss would leave HP.
test('the cost line has no warning while a miss leaves HP', () => {
  renderTyped(typedRoom('tut-t1', { hp: 4 }), fakeRunner([]))
  expect(screen.getByText('A miss costs 3 HP.')).toBeInTheDocument()
})

// Checks a room that pays a no-hints bonus says the full hint ends it, on Beginner and Student alike, and describes the button with it.
test.each(['beginner', 'student'] as const)('the full hint says it ends the no-hints bonus on %s', (difficulty) => {
  renderTyped(typedRoom('elite', { difficulty, bounty: 25 }), fakeRunner([]))
  const line = "Opening the full hint ends this room's +5 no-hints bonus."
  expect(screen.getByText(line)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /^Full hint/ })).toHaveAccessibleDescription(line)
})

// Checks a first-day room, which pays no bonus, says nothing about one.
test('a room with no bonus says nothing about the no-hints bonus', () => {
  renderTyped(typedRoom('tut-t1', { difficulty: 'student' }), fakeRunner([]))
  expect(screen.queryByText(/no-hints bonus/)).toBeNull()
})

// Checks a reload keeps the code the player had typed, so a failed result never shows under an empty editor.
test('a reload keeps the code typed in a round that has a result', async () => {
  const user = userEvent.setup()
  const before = typedRoom('tut-t1')
  const { unmount } = renderTypedWithUnmount(before, fakeRunner([]))
  await user.type(editor(), 'return 1')
  unmount()
  const after = gameReducer(before, { type: 'typedResult', result: t1Result([false, false, false]), nowMs: 0 })
  renderTyped(after, fakeRunner([]))
  expect(editor().value).toBe('def add_bonus(text):\n    return 1')
})

// Checks a round with no result yet starts from its starter code, whatever an earlier draft said.
test('a round with no result starts from its starter code', async () => {
  const user = userEvent.setup()
  const before = typedRoom('tut-t1')
  const { unmount } = renderTypedWithUnmount(before, fakeRunner([]))
  await user.type(editor(), 'return 1')
  unmount()
  renderTyped(before, fakeRunner([]))
  expect(editor().value).toBe('def add_bonus(text):\n    ')
})

// Renders the app on a typed room like renderTyped, and gives back unmount, so a test can stand in for a reload.
function renderTypedWithUnmount(state: GameState, fake: FakeRunner): { unmount(): void } {
  const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })
  return render(<App storage={memoryStorage()} initial={state} arena={arena} runner={() => fake.runner} editor="plain" />)
}
