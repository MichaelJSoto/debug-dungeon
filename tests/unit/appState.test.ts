/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.3
 * Intent: Checks the app state around the game: the run log is kept beside the game, follows every action that changes the run, and Continue run plays it back.
 * Decision: appReducer is pure, so every rule about when the log starts, grows, stays or goes is tested in Node without a page; the provider only stores what this returns. Version 1.1 (stage 6, Task 11): a typed miss that takes the last HP is logged as it lands and replays to the same lost round, so a reload can't take it back, and Continue there ends the run and clears the log. Version 1.2 (stage 6, Task 11 fix round 1): a run left on its lost round by a reload is ended on load, its share and proved tiers banked once and the log cleared, so the title offers no Continue, perks can be bought and a new run starts from that bank; going to the title from a lost round ends the run the same way. Version 1.3 (stage 7): a run ended as the page loads leaves the runLost note once.
 */
import { expect, test } from 'vitest'
import { DEFAULT_SAVE, loadSave, writeSave } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'
import { appReducer, loadAppState, RUN_DROPPED_NOTE } from '../../src/app/appState.ts'
import type { AppState } from '../../src/app/appState.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import type { Floor } from '../../src/core/floor.ts'
import { gameReducer, initialGame, reachable } from '../../src/game/flow.ts'
import type { GameAction } from '../../src/game/actions.ts'
import { RUN_LOG_KEY, replayRun, writeRunLog } from '../../src/game/runLog.ts'
import { greedyPlays, missResult, referenceResult } from '../support/greedyPlayer.ts'

// Makes a fresh save that shares nothing with the frozen default.
function freshSave(): SaveData {
  return structuredClone({ ...DEFAULT_SAVE, provedTiers: [...DEFAULT_SAVE.provedTiers], settings: { ...DEFAULT_SAVE.settings } })
}

// Starts the app on the title with no run log.
function title(save = freshSave()): AppState {
  return { game: initialGame(save, false), log: null }
}

// Sends actions one after another.
function send(state: AppState, ...actions: GameAction[]): AppState {
  return actions.reduce(appReducer, state)
}

// Plays the current card fight with the greedy player until it ends.
function playFight(state: AppState): AppState {
  let s = state
  for (let turn = 0; turn < 40 && s.game.screen === 'fight'; turn++) {
    s = send(s, ...greedyPlays(s.game.fight!).map((uid): GameAction => ({ type: 'playCard', uid })), { type: 'endTurn' })
  }
  return s
}

// A Storage that keeps values in a Map.
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial))
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => void map.set(key, value),
  }
}

// Checks the game itself behaves exactly as the plain reducer does.
test('appReducer moves the game the same way gameReducer does', () => {
  const s = send(title(), { type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' })
  const plain = [{ type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' }].reduce(
    (g, a) => gameReducer(g, a as GameAction),
    initialGame(freshSave(), false),
  )
  expect(s.game).toEqual(plain)
})

// Checks starting a run starts the log and each change adds to it.
test('a new run starts the log and actions add to it', () => {
  const s = send(title(), { type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' })
  expect(s.log!.actions).toEqual([{ type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' }])
  expect(s.log!.check.screen).toBe('fight')
})

// Checks an action the game ignores (a double tap) is not logged.
test('an action that changes nothing is not logged', () => {
  const s = send(title(), { type: 'startTutorial' })
  expect(send(s, { type: 'enterRoom', roomId: 'nowhere' })).toBe(s)
})

// Checks going to the title mid-run keeps the log so the run can be continued.
test('toTitle keeps the log', () => {
  const s = send(title(), { type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' }, { type: 'toTitle' })
  expect(s.game.screen).toBe('title')
  expect(s.log!.actions).toHaveLength(2)
})

// Checks Continue run plays the log back to where the run stood.
test('continueRun replays the run', () => {
  let s = playFight(send(title(), { type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' }))
  const before = s.game
  s = send(s, { type: 'toTitle' }, { type: 'continueRun' })
  expect(s.game).toEqual(before)
})

// Checks Continue run keeps the save-failed flag the page has now.
test('continueRun keeps the current save failed flag', () => {
  let s = send(title(), { type: 'startTutorial' }, { type: 'toTitle' }, { type: 'saveResult', ok: false })
  s = send(s, { type: 'continueRun' })
  expect(s.game.screen).toBe('map')
  expect(s.game.saveFailed).toBe(true)
})

// Checks Continue run with no log, or away from the title, does nothing.
test('continueRun with nothing to continue changes nothing', () => {
  const t = title()
  expect(send(t, { type: 'continueRun' })).toBe(t)
  const map = send(t, { type: 'startTutorial' })
  expect(send(map, { type: 'continueRun' })).toBe(map)
})

// Checks the end of a run clears the log, so a finished run can't be continued or banked again.
test('the run end clears the log', () => {
  let s = send(title(), { type: 'startRun', seed: 'app-loss', difficulty: 'student' }, { type: 'enterRoom', roomId: 'start' })
  for (let turn = 0; turn < 60 && s.game.screen === 'fight'; turn++) s = send(s, { type: 'endTurn' })
  expect(s.game.screen).toBe('runEnd')
  expect(s.log).toBeNull()
})

// Checks a new run started over a saved one replaces it.
test('a new run replaces the old log', () => {
  const s = send(title(), { type: 'startTutorial' }, { type: 'toTitle' }, { type: 'startRun', seed: 'x', difficulty: 'student' })
  expect(s.log!.actions).toEqual([{ type: 'startRun', seed: 'x', difficulty: 'student' }])
})

// Checks loading finds a stored run that replays and offers it.
test('loadAppState offers a stored run that replays', () => {
  const played = send(title(), { type: 'startTutorial' })
  const storage = memoryStorage()
  writeRunLog(storage, played.log!)
  const loaded = loadAppState(storage)
  expect(loaded.game.screen).toBe('title')
  expect(loaded.log).toEqual(played.log)
  expect(loaded.game.notes).toEqual([])
})

// Checks loading drops a stored run that no longer replays, clears it and says so once.
test('loadAppState drops a stale run with a note', () => {
  const played = send(title(), { type: 'startTutorial' })
  const storage = memoryStorage()
  writeRunLog(storage, { ...played.log!, check: { ...played.log!.check, hp: 999 } })
  const loaded = loadAppState(storage)
  expect(loaded.log).toBeNull()
  expect(loaded.game.notes).toEqual(['runDropped'])
  expect(storage.getItem(RUN_LOG_KEY)).toBeNull()
  expect(RUN_DROPPED_NOTE).toBe(
    "This run was from an older version of the game, so it couldn't carry over. Your banked Bug Bounty and proved concepts are safe.",
  )
})

// Checks loading with no storage gives a plain title with the save failed flag.
test('loadAppState with no storage has no run to continue', () => {
  const loaded = loadAppState(null)
  expect(loaded.log).toBeNull()
  expect(loaded.game.saveFailed).toBe(true)
})

// Plays the first day to its first typed room and misses there until the last HP goes, leaving the run on the lost round.
function loseTutorialRound(): AppState {
  let s = playFight(send(title(), { type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' }))
  for (let guard = 0; guard < 5 && s.game.screen !== 'map'; guard++) s = send(s, s.game.screen === 'reward' ? { type: 'chooseReward', pick: 'skip' } : { type: 'continue' })
  s = send(s, { type: 'enterRoom', roomId: 'tut-t1' }, { type: 'typedStart', nowMs: 0 })
  const miss = { status: 'failed' as const, tests: [{ label: "add_bonus('5')", passed: false, expected: '8', got: '5' }], behavior: [], stdout: '' }
  for (let at = 1; at < 60 && s.game.typed!.status === 'playing'; at++) s = send(s, { type: 'typedResult', result: miss, nowMs: at * 1000 })
  return s
}

// Says whether a floor's room leads, through its links, to the target room.
function leadsTo(floor: Floor, from: string, target: string): boolean {
  if (from === target) return true
  return floor.rooms.find((room) => room.id === from)!.next.some((next) => leadsTo(floor, next, target))
}

// Answers every challenge of the current typed room: with its reference, or with a miss each time when miss is set, until the round is won or lost.
function answerTyped(state: AppState, miss: boolean): AppState {
  let s = send(state, { type: 'typedStart', nowMs: 0 })
  for (let at = 1; at < 60 && s.game.screen === 'typed' && s.game.typed!.status === 'playing'; at++) {
    const challenge = PYTHON_CHALLENGES[s.game.typed!.challengeIds[s.game.typed!.index]]
    s = send(s, { type: 'typedResult', result: miss ? missResult(challenge) : referenceResult(challenge), nowMs: at * 1000 })
  }
  return s
}

// Plays a shuffled Beginner run through floor 1's elite, so the run earns Bug Bounty and proves the elite's tiers, then misses the boss until the last HP goes, leaving the run on the lost round.
function loseAtBossAfterElite(): AppState {
  let s = send(title(), { type: 'startRun', seed: 'lost-reload', difficulty: 'beginner' })
  const floor = s.game.floor!
  const elite = floor.rooms.find((room) => room.kind === 'elite')!.id
  for (let step = 0; step < 80 && !(s.game.screen === 'typed' && s.game.typed!.status === 'lost'); step++) {
    const before = s
    const g = s.game
    if (g.screen === 'map') {
      const ahead = reachable(g)
      const eliteDone = g.visited.includes(elite)
      s = send(s, { type: 'enterRoom', roomId: ahead.find((id) => eliteDone || leadsTo(floor, id, elite)) ?? ahead[0] })
    } else if (g.screen === 'fight') s = playFight(s)
    else if (g.screen === 'typed') s = answerTyped(s, g.roomId === floor.bossId)
    else if (g.screen === 'reward') s = send(s, { type: 'chooseReward', pick: 'skip' })
    else if (g.screen === 'rest') s = send(s, { type: 'rest' })
    else s = send(s, { type: 'continue' })
    if (s === before) break
  }
  return s
}

// Checks a typed miss that takes the last HP is kept in the run log as it lands, so a reload replays to the same lost round and can't take the miss back; Continue then ends the run and clears the log.
test('a lost typed round is logged, replays as lost, and Continue clears the log', () => {
  let s = loseTutorialRound()
  expect(s.game.screen).toBe('typed')
  expect(s.game.typed!.status).toBe('lost')
  expect(s.log).not.toBeNull()
  const replayed = replayRun(s.game.save, s.log!)
  expect(replayed).not.toBeNull()
  expect(replayed!.screen).toBe('typed')
  expect(replayed!.typed!.status).toBe('lost')
  expect(replayed!.run!.hp).toBe(0)
  s = send(s, { type: 'continue' })
  expect(s.game.screen).toBe('runEnd')
  expect(s.log).toBeNull()
})

// Checks a run left on its lost round by a reload or a closed tab is ended on the next load, with a note on the title that load only: its share is banked and its proved tiers kept, the log is cleared, and a new run then starts from that bank, so the share is banked exactly once and perks can be bought.
test('a reload on a lost round banks the run once and offers no Continue', () => {
  const lost = loseAtBossAfterElite()
  expect(lost.game.typed!.status).toBe('lost')
  const ended = gameReducer(lost.game, { type: 'continue' })
  expect(ended.banked).toBeGreaterThan(0)
  expect(ended.save.provedTiers.length).toBeGreaterThan(0)
  const storage = memoryStorage()
  writeSave(storage, lost.game.save)
  writeRunLog(storage, lost.log!)
  const loaded = loadAppState(storage)
  expect(loaded.game.screen).toBe('title')
  expect(loaded.log).toBeNull()
  expect(loaded.game.notes).toEqual(['runLost'])
  expect(loaded.game.save.bankedBounty).toBe(ended.save.bankedBounty)
  expect(loaded.game.save.provedTiers).toEqual(ended.save.provedTiers)
  expect(storage.getItem(RUN_LOG_KEY)).toBeNull()
  expect(loadSave(storage).data.bankedBounty).toBe(ended.save.bankedBounty)
  const again = loadAppState(storage)
  expect(again.game.notes).toEqual([])
  expect(again.game.save.bankedBounty).toBe(ended.save.bankedBounty)
  const fresh = send(loaded, { type: 'startRun', seed: 'after-loss', difficulty: 'beginner' })
  expect(fresh.log!.bankedAtStart).toBe(ended.save.bankedBounty)
  expect(fresh.game.save.bankedBounty).toBe(ended.save.bankedBounty)
  expect(fresh.game.save.provedTiers).toEqual(ended.save.provedTiers)
  expect(send(loaded, { type: 'buyPerk', perk: 'linter' }).game.notes).not.toContain('perksAfterRun')
})

// Checks leaving a lost round for the title (the stand-in shown when a screen fails has Back to title) ends the run first, so the share is banked and no lost run is kept to Continue.
test('going to the title from a lost round banks the run and clears the log', () => {
  const lost = loseAtBossAfterElite()
  expect(lost.game.typed!.status).toBe('lost')
  const ended = gameReducer(lost.game, { type: 'continue' })
  const s = send(lost, { type: 'toTitle' })
  expect(s.game.screen).toBe('title')
  expect(s.log).toBeNull()
  expect(s.game.save.bankedBounty).toBe(ended.save.bankedBounty)
  expect(s.game.save.provedTiers).toEqual(ended.save.provedTiers)
})
