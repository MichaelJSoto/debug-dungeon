/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.3
 * Intent: Checks Continue run on the title: it shows when a run is saved, it takes the player back to where they were, and a stale run is dropped with a reassuring note.
 * Decision: Runs are saved through the same pure reducer the page uses, then the app is mounted on that storage, which is what a reload does. Version 1.1 (stage 5, Task 11): Continue run onto a saved bug report shows it without the won fight's flourish, before and after a trip to The Repo; the fake sound is loaded by a first press before Continue, so a flourish asked for would be heard. Version 1.2 (stage 6, Task 11): the report's concept link is found by either of its wordings, See the Loops card in The Repo or See how to prove Loops, since it now says how to prove a tier the save hasn't proved. Version 1.3 (stage 6, Task 11 fix round 1): the report's concept link is found by any of its three wordings, since a tier this run has proved now reads See the Loops card, yours when this run ends.
 */
import { act, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import { appReducer, RUN_DROPPED_NOTE } from '../../src/app/appState.ts'
import type { AppState } from '../../src/app/appState.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { initialGame } from '../../src/game/flow.ts'
import type { GameAction } from '../../src/game/actions.ts'
import { RUN_LOG_KEY, writeRunLog } from '../../src/game/runLog.ts'
import { greedyPlays } from '../support/greedyPlayer.ts'
import type { SoundPlayer } from '../../src/sound/sfx.ts'
import { memoryStorage } from './support/memoryStorage.ts'

// Plays actions on a fresh title the way the page would and returns where it ends up.
function played(...actions: GameAction[]): AppState {
  return actions.reduce(appReducer, { game: initialGame(structuredClone(DEFAULT_SAVE), false), log: null })
}

// Plays the tutorial's moth fight with the greedy player, then goes on to the map.
function pastTheMoth(): AppState {
  let s = played({ type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' })
  for (let turn = 0; turn < 40 && s.game.screen === 'fight'; turn++) {
    const plays = greedyPlays(s.game.fight!).map((uid): GameAction => ({ type: 'playCard', uid }))
    s = [...plays, { type: 'endTurn' } as GameAction].reduce(appReducer, s)
  }
  for (let i = 0; i < 5 && s.game.screen !== 'map'; i++) {
    s = appReducer(s, s.game.screen === 'reward' ? { type: 'chooseReward', pick: 'skip' } : { type: 'continue' })
  }
  return s
}

// Plays the tutorial's moth fight with the greedy player until it is won, leaving the player on its bug report.
function onTheMothReport(): AppState {
  let s = played({ type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' })
  for (let turn = 0; turn < 40 && s.game.screen === 'fight'; turn++) {
    const plays = greedyPlays(s.game.fight!).map((uid): GameAction => ({ type: 'playCard', uid }))
    s = [...plays, { type: 'endTurn' } as GameAction].reduce(appReducer, s)
  }
  return s
}

// Makes a fake sound loader whose player records the name of each effect it plays.
function fakeSound(): { load: () => Promise<SoundPlayer>; played: string[]; unlocked: Promise<void> } {
  const played: string[] = []
  let unlock = () => {}
  const unlocked = new Promise<void>((resolve) => {
    unlock = resolve
  })
  const player = { unlock, play: (sfx: string) => void played.push(sfx), suspend: () => undefined, resume: () => undefined }
  return { load: () => Promise.resolve(player as unknown as SoundPlayer), played, unlocked }
}

// Lists the accent buttons on the page by their names.
function accentButtons(): string[] {
  return screen
    .getAllByRole('button')
    .filter((b) => b.dataset.variant === 'accent')
    .map((b) => b.textContent ?? '')
}

// Checks a saved run makes Continue run the one accent action, with the usual start button quiet beside it.
test('a saved run shows Continue run as the accent', () => {
  const storage = memoryStorage()
  writeRunLog(storage, played({ type: 'startTutorial' }).log!)
  render(<App storage={storage} />)
  expect(accentButtons()).toEqual(['Continue run'])
  expect(screen.getByRole('button', { name: 'Start your first day' })).toHaveAttribute('data-variant', 'quiet')
})

// Checks Continue run lands on the screen the run was on, with the same HP.
test('Continue run returns to the saved screen', async () => {
  const user = userEvent.setup()
  const run = pastTheMoth()
  expect(run.game.screen).toBe('map')
  expect(run.game.visited).toEqual(['tut-moth'])
  const storage = memoryStorage()
  writeRunLog(storage, run.log!)
  render(<App storage={storage} />)
  await user.click(screen.getByRole('button', { name: 'Continue run' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
  expect(screen.getByText(`HP ${run.game.run!.hp} of ${run.game.run!.maxHp}`)).toBeInTheDocument()
})

// Checks a run that no longer replays is dropped once with the reassuring note and no Continue run.
test('a stale run shows the dropped note and no Continue run', () => {
  const storage = memoryStorage()
  const log = played({ type: 'startTutorial' }).log!
  writeRunLog(storage, { ...log, check: { ...log.check, hp: 1 } })
  render(<App storage={storage} />)
  expect(screen.getByText(RUN_DROPPED_NOTE)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Continue run' })).not.toBeInTheDocument()
  expect(accentButtons()).toEqual(['Start your first day'])
  expect(storage.getItem(RUN_LOG_KEY)).toBeNull()
})

// Checks the page writes the log as the player goes, so a reload finds it.
test('starting the first day saves the run for a reload', async () => {
  const user = userEvent.setup()
  const storage = memoryStorage()
  const { unmount } = render(<App storage={storage} />)
  await user.click(screen.getByRole('button', { name: 'Start your first day' }))
  await screen.findByRole('heading', { level: 1, name: 'The floor map' })
  await waitFor(() => expect(storage.getItem(RUN_LOG_KEY)).not.toBeNull())
  unmount()
  render(<App storage={storage} />)
  expect(screen.getByRole('button', { name: 'Continue run' })).toBeInTheDocument()
})

// Checks a storage that refuses writes keeps the game going, shows the save note, and offers no Continue run next time.
test('refused storage shows the save note and no Continue run on the next visit', async () => {
  const user = userEvent.setup()
  const storage = memoryStorage({ refuseWrites: true })
  const { unmount } = render(<App storage={storage} />)
  await user.click(screen.getByRole('button', { name: 'Start your first day' }))
  await screen.findByRole('heading', { level: 1, name: 'The floor map' })
  expect(await screen.findByText(/Your progress may not be kept/)).toBeInTheDocument()
  unmount()
  render(<App storage={storage} />)
  expect(screen.queryByRole('button', { name: 'Continue run' })).not.toBeInTheDocument()
})

// Checks Continue run onto a saved bug report shows the report without the won fight's flourish, which played when the fight was won, and that the report is the real one.
test('resumeOnReportDoesNotPlayFlourish', async () => {
  const run = onTheMothReport()
  expect(run.game.screen).toBe('report')
  const storage = memoryStorage()
  writeRunLog(storage, run.log!)
  const sound = fakeSound()
  const user = userEvent.setup()
  render(<App storage={storage} sound={sound.load} />)
  await user.click(document.body)
  await sound.unlocked
  await user.click(screen.getByRole('button', { name: 'Continue run' }))
  expect(await screen.findByRole('heading', { level: 2, name: 'What it did' })).toBeInTheDocument()
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  expect(sound.played).not.toContain('fightWon')
  await user.click(screen.getByRole('button', { name: /^See (the .* card|how to prove )/ }))
  await user.click(await screen.findByRole('button', { name: 'Back to the bug report' }))
  expect(await screen.findByRole('heading', { level: 2, name: 'What it did' })).toBeInTheDocument()
  expect(sound.played).not.toContain('fightWon')
})
