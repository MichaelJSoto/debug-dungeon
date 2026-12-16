/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.0
 * Intent: Checks sound through the real screens: nothing loads before the first press, the sound switch silences everything, a hidden page suspends, Settings shows Sound and Volume as native controls and plays one sample on a change, a skipped fight playback plays none of its queued sounds, the tests ticking in, a purchase and a won fight each play their effect, and a browser with no audio or one that refuses to resume stays silent and keeps its controls.
 * Decision: The app is given a fake sound loader whose player records every call, so each test reads exactly which effects were asked for and when. The tests for a browser without audio use the real loader and the real player instead, since jsdom has no AudioContext, which is the very browser Review Focus 4 asks about.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../src/App.tsx'
import type { ArenaHandle } from '../../src/arena/types.ts'
import type { LoadSound } from '../../src/app/SoundProvider.tsx'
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

// Checks moving on from a won fight's report to the card reward plays the flourish once.
test('arriving at the card reward plays the fight won flourish', async () => {
  const sound = fakeSound()
  const s = gameReducer(gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'sound-ui', difficulty: 'student' }), { type: 'enterRoom', roomId: 'start' })
  const bugId = s.floor!.rooms.find((r) => r.id === 'start')!.bugId!
  renderWith(sound, { ...s, screen: 'report', fight: null, report: { bugId, bounty: 10, provedTiers: [], bonuses: [] } })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Pick a card' })).toBeInTheDocument()
  expect(sound.played).toEqual(['fightWon@medium'])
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

// Checks a browser whose AudioContext throws when made, or refuses to resume, plays silently with no error and keeps the controls.
test('resumeRejectionIsSwallowed', async () => {
  for (const Context of [
    class {
      // Refuses to be made, as a locked down browser can.
      constructor() {
        throw new Error('not allowed')
      }
    },
    class {
      state = 'suspended'
      // Refuses to resume, as a browser that blocks audio does.
      resume() {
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
})
