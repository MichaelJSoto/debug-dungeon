/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.7
 * Intent: Checks sound through the real screens: nothing loads before the first press, the sound switch silences everything and makes no audio context until it is turned on, a hidden page suspends, Settings shows Sound and Volume as native controls and plays one sample on a change, a skipped fight playback plays none of its queued sounds, the tests ticking in, a purchase and a won fight each play their effect, resting and the walk down to floor 2 play the heal chirp only when they heal, a won fight plays its flourish once on the bug report and never again on the screens after it, a context a touch phone keeps suspended is resumed again inside every later press until it runs, and a browser with no audio or one that refuses to resume stays silent and keeps its controls.
 * Decision: The app is given a fake sound loader whose player records every call, so each test reads exactly which effects were asked for and when. The tests for a browser without audio, and for a phone whose context stays suspended, use the real loader and the real player over a stubbed AudioContext instead, since the presses that wake the context sit in the real loader. Presses there are fired with fireEvent, one at a time, so a resume counted right after a press is one the press made itself, as Safari needs. Version 1.3 (stage 6, Task 8): a context that has run and is then interrupted or suspended while the page shows, as a phone call does on an iPhone, is resumed inside the next press and the presses are let go once it runs; one that stops while the page is hidden adds no listeners, and showing the page resumes it through the visibility path. A fake context that fires statechange stands in for the real one. Version 1.4 (stage 6, Task 8 fix round 1): an answered call usually hides the page, and when it shows again an iPhone may refuse the resume made outside a press, so the context stays stopped and fires no statechange; the next press must still resume it, and the presses are let go once it runs. The fake context can refuse resumes for that. A game that unmounts leaves no listeners on its context, the page or the window, so nothing carries into the next test. Version 1.5 (stage 6, Task 11): the report's concept link is found by either of its wordings, since it now says how to prove a tier the save hasn't proved. Version 1.6 (stage 6, Task 11 fix round 1): the report's concept link is found by any of its three wordings, since a tier this run has proved now reads See the Loops card, yours when this run ends. Version 1.7 (stage 7): the rest button is found by its new name, Rest.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../src/App.tsx'
import type { ArenaHandle } from '../../src/arena/types.ts'
import type { LoadSound } from '../../src/app/SoundProvider.tsx'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { BUGS } from '../../src/core/bugs.ts'
import { makeCard } from '../../src/core/cards.ts'
import type { CardId } from '../../src/core/cards.ts'
import { cardFace } from '../../src/core/cardText.ts'
import { startFight } from '../../src/core/fight.ts'
import { rewardOffers } from '../../src/core/rewards.ts'
import { createRng } from '../../src/core/rng.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'
import { startTypedFight } from '../../src/core/typedFight.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import type { PythonRunner } from '../../src/runner/pythonRunner.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import type { SoundPlayer } from '../../src/sound/sfx.ts'
import { memoryStorage } from './support/memoryStorage.ts'

/** A fake player, the loader that hands it out, and every effect it was asked to play. */
interface FakeSound {
  load: LoadSound & ReturnType<typeof vi.fn>
  player: { [K in keyof SoundPlayer]: ReturnType<typeof vi.fn> }
  played: string[]
}

// Makes a fake loader whose player records each play as "effect" or "effect@volume".
function fakeSound(): FakeSound {
  const played: string[] = []
  const player = {
    unlock: vi.fn(),
    play: vi.fn((sfx: string, volume: string) => played.push(`${sfx}@${volume}`)),
    suspend: vi.fn(),
    resume: vi.fn(),
  }
  const load = vi.fn(() => Promise.resolve(player as unknown as SoundPlayer)) as FakeSound['load']
  return { load, player, played }
}

// Stands in for the Phaser arena.
const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })

// Makes a save with the given settings changed.
function saveWith(settings: Partial<SaveData['settings']>): SaveData {
  const save = structuredClone(DEFAULT_SAVE)
  return { ...save, settings: { ...save.settings, ...settings } }
}

// Renders the app at the title, or on a given state, with the fake sound.
function renderWith(sound: FakeSound, initial?: GameState, extra: Record<string, unknown> = {}): void {
  render(<App storage={memoryStorage()} initial={initial} arena={arena} sound={sound.load} editor="plain" {...extra} />)
}

// Builds a tutorial fight on the moth whose deck is exactly these cards, with the given save.
function fightWith(ids: CardId[], save: SaveData = structuredClone(DEFAULT_SAVE)): GameState {
  let state = initialGame(save, false)
  state = gameReducer(state, { type: 'startTutorial' })
  state = gameReducer(state, { type: 'enterRoom', roomId: 'tut-moth' })
  const deck = ids.map((id, i) => makeCard(id, `c${i}`))
  const fight = startFight(BUGS.infiniteLoopMoth, deck, { hp: state.run!.hp, maxHp: state.run!.maxHp }, createRng('ui'))
  return { ...state, fight }
}

// Finds a hand card's button by its card id.
function handCard(id: CardId): HTMLElement {
  const label = cardFace(makeCard(id, 'x')).label
  return within(screen.getByRole('group', { name: 'Your hand' })).getByRole('button', { name: (name) => name === label || name.startsWith(`${label} `) })
}

// Opens Settings from the title.
async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Settings' }))
}

// Puts back the browser's own AudioContext and visibility after each test.
afterEach(() => {
  CallContext.refuses = false
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'hidden')
})

// Checks nothing loads before the first press, and one press anywhere loads the player once and unlocks it.
test('nothingIsCreatedBeforeTheFirstPress', async () => {
  const sound = fakeSound()
  renderWith(sound)
  expect(sound.load).not.toHaveBeenCalled()
  const user = userEvent.setup()
  await user.click(document.body)
  await user.keyboard('a')
  await waitFor(() => expect(sound.player.unlock).toHaveBeenCalledTimes(1))
  expect(sound.load).toHaveBeenCalledTimes(1)
})

// Checks a game with the sound switch off plays nothing, not even a Settings sample, and turning it on plays one.
test('soundOffPlaysNothing', async () => {
  const sound = fakeSound()
  renderWith(sound, initialGame(saveWith({ sound: false }), false))
  const user = userEvent.setup()
  await openSettings(user)
  await user.click(screen.getByRole('radio', { name: 'Loud' }))
  expect(sound.played).toEqual([])
  await user.click(screen.getByRole('checkbox', { name: /Sound effects/ }))
  expect(sound.played).toEqual(['testPass@loud'])
})

// Checks a hidden page suspends the sound and a visible one resumes it.
test('hiddenPageSuspends', async () => {
  const sound = fakeSound()
  renderWith(sound)
  const user = userEvent.setup()
  await user.click(document.body)
  await waitFor(() => expect(sound.player.unlock).toHaveBeenCalled())
  Object.defineProperty(document, 'hidden', { value: true, configurable: true })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  expect(sound.player.suspend).toHaveBeenCalledTimes(1)
  Object.defineProperty(document, 'hidden', { value: false, configurable: true })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  expect(sound.player.resume).toHaveBeenCalledTimes(1)
})

// Checks Settings shows Sound as a native checkbox and Volume as native radios, and each change plays one sample at the new volume.
test('Settings shows Sound and Volume as native controls and a change plays one sample', async () => {
  const sound = fakeSound()
  renderWith(sound)
  const user = userEvent.setup()
  await openSettings(user)
  const group = screen.getByRole('group', { name: 'Sound' })
  const toggle = within(group).getByRole('checkbox', { name: /Sound effects/ })
  expect(toggle.tagName).toBe('INPUT')
  expect(toggle).toBeChecked()
  const volume = screen.getByRole('group', { name: 'Volume' })
  const radios = within(volume).getAllByRole('radio')
  expect(radios.map((r) => r.tagName)).toEqual(['INPUT', 'INPUT', 'INPUT'])
  expect(within(volume).getByRole('radio', { name: 'Medium' })).toBeChecked()
  await user.click(within(volume).getByRole('radio', { name: 'Loud' }))
  expect(sound.played).toEqual(['testPass@loud'])
  await user.click(toggle)
  expect(sound.played).toEqual(['testPass@loud'])
  await user.click(toggle)
  expect(sound.played).toEqual(['testPass@loud', 'testPass@loud'])
})

// Checks a played card ticks, and a skipped playback plays none of the sounds still queued after the skip.
test('skipping a fight playback plays none of its queued sounds', async () => {
  const sound = fakeSound()
  renderWith(sound, fightWith(['print', 'assign', 'break', 'tryExcept', 'squash']))
  const user = userEvent.setup()
  await user.click(handCard('print'))
  expect(sound.played).toEqual(['cardPlayed@medium'])
  await user.click(screen.getByRole('button', { name: 'End turn' }))
  expect(sound.played).toEqual(['cardPlayed@medium', 'tick@medium'])
  await user.keyboard('x')
  await waitFor(() => expect(screen.getByText('Turn 2')).toBeInTheDocument(), { timeout: 300 })
  await act(() => new Promise((r) => setTimeout(r, 1500)))
  expect(sound.played).toEqual(['cardPlayed@medium', 'tick@medium'])
})

// Checks a turn left to play out sounds each step where it happens: the first line's tick, the hit and the bug's heal.
test('a fight playback sounds each step as it plays', async () => {
  const sound = fakeSound()
  renderWith(sound, fightWith(['print', 'assign', 'break', 'tryExcept', 'squash']))
  const user = userEvent.setup()
  await user.click(handCard('print'))
  await user.click(screen.getByRole('button', { name: 'End turn' }))
  await waitFor(() => expect(screen.getByText('Turn 2')).toBeInTheDocument(), { timeout: 4000 })
  expect(sound.played).toEqual(['cardPlayed@medium', 'tick@medium', 'bugHit@medium', 'heal@medium'])
})

// Checks the tests ticking in play one pass or fail sound each, in the order the rows appear.
test('each test row that ticks in plays its pass or fail sound', async () => {
  const sound = fakeSound()
  let state = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startTutorial' })
  const room = state.floor!.rooms.find((r) => r.id === 'tut-t1')!
  state = { ...state, screen: 'typed', roomId: room.id, visited: [...state.visited, room.id], typed: startTypedFight(room, { hp: state.run!.hp, maxHp: state.run!.maxHp }, 0) }
  const result: RoundResult = {
    status: 'failed',
    tests: [
      { label: "add_bonus('5')", passed: true, expected: '8', got: '8' },
      { label: "add_bonus('0')", passed: false, expected: '3', got: "'03'" },
    ],
    behavior: [],
    stdout: '',
  }
  const runner: PythonRunner = { ready: Promise.resolve(), run: async () => result, dispose: () => undefined }
  renderWith(sound, state, { runner: () => runner })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await waitFor(() => expect(sound.played).toEqual(['testPass@medium', 'testFail@medium']), { timeout: 4000 })
})

// Checks a purchase in the shop plays the coin tick once.
test('buying in the shop plays the spend sound', async () => {
  const sound = fakeSound()
  const s = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'sound-ui', difficulty: 'student' })
  const room = s.floor!.rooms.find((r) => r.kind === 'shop')!
  renderWith(sound, { ...s, screen: 'shop', roomId: room.id, visited: ['start', room.id], offers: rewardOffers(createRng('shop'), room.id), run: { ...s.run!, bounty: 50 } })
  const user = userEvent.setup()
  await user.click(within(screen.getByRole('group', { name: 'Cards for sale' })).getAllByRole('button')[0])
  expect(sound.played).toEqual(['spend@medium'])
})

// Checks moving on from a won fight's report to the card reward plays no second flourish, since the report already played it.
test('the card reward plays no second flourish', async () => {
  const sound = fakeSound()
  const s = gameReducer(gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'sound-ui', difficulty: 'student' }), { type: 'enterRoom', roomId: 'start' })
  const bugId = s.floor!.rooms.find((r) => r.id === 'start')!.bugId!
  renderWith(sound, { ...s, screen: 'report', fight: null, report: { bugId, bounty: 10, provedTiers: [], bonuses: [] } })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Pick a card' })).toBeInTheDocument()
  expect(sound.played).toEqual([])
})

// Makes a result that passes every check of a challenge.
function passedResult(id: string): RoundResult {
  const challenge = PYTHON_CHALLENGES[id]
  return {
    status: 'passed',
    tests: challenge.valueTests.map((_, i) => ({ label: `test ${i + 1}`, passed: true, expected: 'ok', got: 'ok' })),
    behavior: challenge.behaviorChecks.map((c) => ({ kind: c.kind, passed: true })),
    stdout: '',
  }
}

// Stands the player in the boss room on its last challenge, in a shuffled run on floor 1 or in the tutorial, where the boss is the last.
function bossOnLastChallenge(tutorial: boolean): GameState {
  let s = initialGame(structuredClone(DEFAULT_SAVE), false)
  if (tutorial) {
    s = gameReducer(s, { type: 'startTutorial' })
    s = { ...s, roomId: 'tut-rest', visited: ['tut-moth', 'tut-t1', 'tut-beetle', 'tut-t2', 'tut-t3', 'tut-rest'] }
  } else {
    s = gameReducer(s, { type: 'startRun', seed: 'sound-boss', difficulty: 'student' })
    const parent = s.floor!.rooms.find((r) => r.next.includes('boss'))!
    s = { ...s, roomId: parent.id, visited: ['start', parent.id] }
  }
  s = gameReducer(s, { type: 'enterRoom', roomId: 'boss' })
  const ids = s.typed!.challengeIds
  for (const id of ids.slice(0, -1)) s = gameReducer(s, { type: 'typedResult', result: passedResult(id), nowMs: 1 })
  return s
}

// Solves the boss's last challenge with a runner that passes everything, then waits for its bug report.
async function beatTheBoss(sound: FakeSound, tutorial: boolean, user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const runner: PythonRunner = { ready: Promise.resolve(), run: async (id) => passedResult(id), dispose: () => undefined }
  renderWith(sound, bossOnLastChallenge(tutorial), { runner: () => runner })
  await user.click(screen.getByRole('button', { name: 'Run code' }))
  await user.click(await screen.findByRole('button', { name: 'Continue' }, { timeout: 4000 }))
  expect(await screen.findByRole('heading', { level: 2, name: 'What it did' })).toBeInTheDocument()
}

// Counts the flourishes played so far.
function flourishes(sound: FakeSound): number {
  return sound.played.filter((p) => p.startsWith('fightWon')).length
}

// Checks beating the Logic Bomb plays the flourish on its report, and a trip to The Repo and the walk down to floor 2 play no more.
test('beating the floor 1 boss plays the flourish once, on its bug report', async () => {
  const sound = fakeSound()
  const user = userEvent.setup()
  await beatTheBoss(sound, false, user)
  expect(flourishes(sound)).toBe(1)
  await user.click(screen.getByRole('button', { name: /^See (the .* card|how to prove )/ }))
  await user.click(await screen.findByRole('button', { name: 'Back to the bug report' }))
  expect(await screen.findByRole('heading', { level: 2, name: 'What it did' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 1 cleared' })).toBeInTheDocument()
  expect(flourishes(sound)).toBe(1)
})

// Checks beating the final boss plays the flourish on its report and the won run end after it stays quiet, so one won fight plays one flourish.
test('beating the final boss plays one flourish, not a second on the run end', async () => {
  const sound = fakeSound()
  const user = userEvent.setup()
  await beatTheBoss(sound, true, user)
  expect(flourishes(sound)).toBe(1)
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Run won' })).toBeInTheDocument()
  expect(flourishes(sound)).toBe(1)
  expect(sound.played.filter((p) => p.startsWith('runLost'))).toEqual([])
})

/** A fake audio context that stays suspended, as a touch phone keeps one made in a press that grants no audio, until a test lets it run. */
class SleepyContext {
  static made: SleepyContext[] = []
  static wakes = false
  state = 'suspended'
  resumes = 0
  currentTime = 0
  // Keeps every context made, so the test can read it.
  constructor() {
    SleepyContext.made.push(this)
  }
  // Counts the resume and runs only once the test allows it.
  resume() {
    this.resumes++
    if (SleepyContext.wakes) this.state = 'running'
    return Promise.resolve()
  }
  // Suspends the context.
  suspend() {
    this.state = 'suspended'
    return Promise.resolve()
  }
}

// Checks a context still suspended after the first press is resumed again, right inside every later press, until it runs, and then left alone.
test('a context a touch phone keeps suspended is resumed inside every later press until it runs', async () => {
  SleepyContext.made = []
  SleepyContext.wakes = false
  vi.stubGlobal('AudioContext', SleepyContext)
  render(<App storage={memoryStorage()} arena={arena} />)
  fireEvent.pointerDown(document.body)
  expect(SleepyContext.made).toHaveLength(1)
  const ctx = SleepyContext.made[0]
  expect(ctx.resumes).toBe(1)
  await act(() => new Promise((r) => setTimeout(r, 50)))
  for (const press of [fireEvent.pointerUp, fireEvent.touchEnd, fireEvent.click, fireEvent.keyDown]) {
    const before = ctx.resumes
    press(document.body)
    expect(ctx.resumes).toBe(before + 1)
  }
  SleepyContext.wakes = true
  fireEvent.pointerUp(document.body)
  expect(ctx.state).toBe('running')
  const after = ctx.resumes
  fireEvent.click(document.body)
  fireEvent.keyDown(document.body)
  expect(ctx.resumes).toBe(after)
  expect(SleepyContext.made).toHaveLength(1)
})

/** A fake audio context that runs on its first resume and that a test can knock out of running, as a phone call, Siri or another app's audio does on an iPhone, telling its listeners as a real one does. */
class CallContext extends EventTarget {
  static made: CallContext[] = []
  static refuses = false
  state = 'suspended'
  resumes = 0
  currentTime = 0
  // Keeps every context made, so the test can read it.
  constructor() {
    super()
    CallContext.made.push(this)
  }
  // Counts the resume and runs, telling the listeners when the state changes; while the test says it refuses, as an iPhone refuses a resume outside a press, it stays as it is.
  resume() {
    this.resumes++
    if (!CallContext.refuses) this.moveTo('running')
    return Promise.resolve()
  }
  // Suspends the context.
  suspend() {
    this.moveTo('suspended')
    return Promise.resolve()
  }
  // Moves to a state and fires statechange when it changed, as the browser does.
  moveTo(state: string) {
    if (this.state === state) return
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

// Counts the resumes a list of presses makes, one press at a time.
function resumesFrom(ctx: CallContext, presses: ((el: HTMLElement) => boolean)[]): number {
  const before = ctx.resumes
  for (const press of presses) press(document.body)
  return ctx.resumes - before
}

// Checks a context that has run and is then interrupted while the page shows is resumed inside the next press, and the presses are let go again once it runs.
test('a context a call interrupts is resumed inside the next press, then left alone', async () => {
  CallContext.made = []
  vi.stubGlobal('AudioContext', CallContext)
  render(<App storage={memoryStorage()} arena={arena} />)
  fireEvent.pointerDown(document.body)
  expect(CallContext.made).toHaveLength(1)
  const ctx = CallContext.made[0]
  await act(() => new Promise((r) => setTimeout(r, 50)))
  expect(ctx.state).toBe('running')
  resumesFrom(ctx, [fireEvent.pointerUp])
  expect(resumesFrom(ctx, [fireEvent.pointerUp, fireEvent.click, fireEvent.keyDown])).toBe(0)
  for (const state of ['interrupted', 'suspended']) {
    ctx.moveTo(state)
    expect(resumesFrom(ctx, [fireEvent.pointerUp])).toBe(1)
    expect(ctx.state).toBe('running')
    expect(resumesFrom(ctx, [fireEvent.pointerUp, fireEvent.touchEnd, fireEvent.click, fireEvent.keyDown])).toBe(0)
  }
  expect(CallContext.made).toHaveLength(1)
})

// Checks a context that stops running while the page is hidden adds no press listeners, since showing the page again resumes it through the visibility path.
test('a context that stops while the page is hidden waits for the page to show', async () => {
  CallContext.made = []
  vi.stubGlobal('AudioContext', CallContext)
  render(<App storage={memoryStorage()} arena={arena} />)
  fireEvent.pointerDown(document.body)
  const ctx = CallContext.made[0]
  await act(() => new Promise((r) => setTimeout(r, 50)))
  resumesFrom(ctx, [fireEvent.pointerUp])
  Object.defineProperty(document, 'hidden', { value: true, configurable: true })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  expect(ctx.state).toBe('suspended')
  ctx.moveTo('interrupted')
  expect(resumesFrom(ctx, [fireEvent.pointerUp, fireEvent.click, fireEvent.keyDown])).toBe(0)
  Object.defineProperty(document, 'hidden', { value: false, configurable: true })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  expect(ctx.resumes).toBeGreaterThan(1)
  expect(ctx.state).toBe('running')
  expect(resumesFrom(ctx, [fireEvent.pointerUp, fireEvent.click, fireEvent.keyDown])).toBe(0)
})

// Checks a context a call leaves stopped is resumed inside the next press when the page shows again and the resume outside a press was refused, as an answered call hides the page on an iPhone; once it runs the presses are let go.
test('a context still stopped when the page shows again is resumed inside the next press', async () => {
  CallContext.made = []
  vi.stubGlobal('AudioContext', CallContext)
  render(<App storage={memoryStorage()} arena={arena} />)
  fireEvent.pointerDown(document.body)
  const ctx = CallContext.made[0]
  await act(() => new Promise((r) => setTimeout(r, 50)))
  resumesFrom(ctx, [fireEvent.pointerUp])
  Object.defineProperty(document, 'hidden', { value: true, configurable: true })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  ctx.moveTo('interrupted')
  CallContext.refuses = true
  Object.defineProperty(document, 'hidden', { value: false, configurable: true })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  expect(ctx.state).toBe('interrupted')
  CallContext.refuses = false
  expect(resumesFrom(ctx, [fireEvent.pointerUp])).toBe(1)
  expect(ctx.state).toBe('running')
  expect(resumesFrom(ctx, [fireEvent.pointerUp, fireEvent.touchEnd, fireEvent.click, fireEvent.keyDown])).toBe(0)
})

// Checks a game that unmounts lets go of its context: a later stop or a page shown again adds no press listeners.
test('unmounting the game stops watching its audio context', async () => {
  CallContext.made = []
  vi.stubGlobal('AudioContext', CallContext)
  const { unmount } = render(<App storage={memoryStorage()} arena={arena} />)
  fireEvent.pointerDown(document.body)
  const ctx = CallContext.made[0]
  await act(() => new Promise((r) => setTimeout(r, 50)))
  resumesFrom(ctx, [fireEvent.pointerUp])
  unmount()
  ctx.moveTo('interrupted')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(resumesFrom(ctx, [fireEvent.pointerUp, fireEvent.click, fireEvent.keyDown])).toBe(0)
})

// Checks a game with sound off makes no audio context on a press, and the Settings press that turns sound on makes one and resumes it.
test('sound off makes no audio context until Settings turns it on', async () => {
  SleepyContext.made = []
  SleepyContext.wakes = true
  vi.stubGlobal('AudioContext', SleepyContext)
  render(<App storage={memoryStorage()} initial={initialGame(saveWith({ sound: false }), false)} arena={arena} />)
  const user = userEvent.setup()
  await user.click(document.body)
  await openSettings(user)
  expect(SleepyContext.made).toHaveLength(0)
  await user.click(screen.getByRole('checkbox', { name: /Sound effects/ }))
  expect(SleepyContext.made).toHaveLength(1)
  expect(SleepyContext.made[0].resumes).toBeGreaterThan(0)
})

// Checks a browser with no AudioContext plays silently through the real player and still shows the sound controls.
test('noAudioContextPlaysSilently', async () => {
  vi.stubGlobal('AudioContext', undefined)
  const errors = vi.spyOn(console, 'error')
  render(<App storage={memoryStorage()} arena={arena} />)
  const user = userEvent.setup()
  await openSettings(user)
  await user.click(screen.getByRole('radio', { name: 'Loud' }))
  await user.click(screen.getByRole('checkbox', { name: /Sound effects/ }))
  await user.click(screen.getByRole('checkbox', { name: /Sound effects/ }))
  expect(screen.getByRole('checkbox', { name: /Sound effects/ })).toBeChecked()
  expect(screen.getByRole('radio', { name: 'Loud' })).toBeChecked()
  expect(errors).not.toHaveBeenCalled()
  errors.mockRestore()
})

// Checks a browser whose AudioContext throws when made, or refuses to resume, plays silently with no error and keeps the controls, and that each was really asked.
test('resumeRejectionIsSwallowed', async () => {
  const made = vi.fn()
  const resumed = vi.fn()
  for (const Context of [
    class {
      // Refuses to be made, as a locked down browser can.
      constructor() {
        made()
        throw new Error('not allowed')
      }
    },
    class {
      state = 'suspended'
      // Refuses to resume, as a browser that blocks audio does.
      resume() {
        resumed()
        return Promise.reject(new Error('not allowed'))
      }
    },
  ]) {
    vi.stubGlobal('AudioContext', Context)
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    const { unmount } = render(<App storage={memoryStorage()} arena={arena} />)
    const user = userEvent.setup()
    await openSettings(user)
    await user.click(screen.getByRole('radio', { name: 'Quiet' }))
    await act(() => new Promise((r) => setTimeout(r, 50)))
    await user.click(screen.getByRole('radio', { name: 'Loud' }))
    await act(() => new Promise((r) => setTimeout(r, 50)))
    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
    expect(screen.getByRole('group', { name: 'Volume' })).toBeInTheDocument()
    unmount()
  }
  expect(made).toHaveBeenCalled()
  expect(resumed).toHaveBeenCalled()
})

// Builds a fixed-seed run standing on the given screen with the given HP.
function standingOn(screenName: 'rest' | 'betweenFloors', hp: number): GameState {
  const s = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'sound-ui', difficulty: 'student' })
  if (screenName === 'betweenFloors') return { ...s, screen: 'betweenFloors', run: { ...s.run!, hp, floorsCleared: 1 } }
  const room = s.floor!.rooms.find((r) => r.kind === 'rest')!
  return { ...s, screen: 'rest', roomId: room.id, visited: ['start', room.id], run: { ...s.run!, hp } }
}

// Checks resting plays the heal chirp once, the same chirp a bug's heal plays.
test('resting plays the heal sound', async () => {
  const sound = fakeSound()
  renderWith(sound, standingOn('rest', 20))
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Rest' }))
  expect(sound.played).toEqual(['heal@medium'])
})

// Checks leaving a rest stop without resting plays nothing.
test('leaving a rest stop without resting plays no sound', async () => {
  const sound = fakeSound()
  renderWith(sound, standingOn('rest', 20))
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Leave without resting' }))
  expect(sound.played).toEqual([])
})

// Checks the walk down to floor 2 plays the heal chirp once when it heals.
test('going down to floor 2 with HP to heal plays the heal sound', async () => {
  const sound = fakeSound()
  renderWith(sound, standingOn('betweenFloors', 10))
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Go down to floor 2' }))
  expect(sound.played).toEqual(['heal@medium'])
})

// Checks the walk down at full HP heals nothing, so it plays nothing.
test('going down to floor 2 at full HP plays no sound', async () => {
  const sound = fakeSound()
  const s = standingOn('betweenFloors', 1)
  renderWith(sound, { ...s, run: { ...s.run!, hp: s.run!.maxHp } })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Go down to floor 2' }))
  expect(sound.played).toEqual([])
})
