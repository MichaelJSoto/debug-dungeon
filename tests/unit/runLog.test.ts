/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the run log: a run in progress is kept as its own list of actions and played back to the same state after a reload.
 * Decision: The reducer is pure, so replaying the actions is the whole save; these tests play real runs, then replay them, and check every way a log can be stale, broken or already banked returns null instead of a wrong run.
 */
import { expect, test } from 'vitest'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import type { Challenge } from '../../src/challenges/types.ts'
import { gameReducer, initialGame, reachable } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import type { GameAction } from '../../src/game/actions.ts'
import {
  RUN_LOG_KEY,
  appendLog,
  clearRunLog,
  readRunLog,
  replayRun,
  shouldLog,
  startLog,
  writeRunLog,
} from '../../src/game/runLog.ts'
import type { RunLog } from '../../src/game/runLog.ts'
import { greedyPlays } from '../support/greedyPlayer.ts'

/** The build version the tests log under. */
const BUILD = '0.3.0+test'

// Makes a fresh save that shares nothing with the frozen default.
function freshSave(): SaveData {
  return structuredClone({ ...DEFAULT_SAVE, provedTiers: [...DEFAULT_SAVE.provedTiers], settings: { ...DEFAULT_SAVE.settings } })
}

/** A live game and the log kept beside it, the way the app keeps them. */
interface Played {
  state: GameState
  log: RunLog | null
}

// Sends one action to the live game and keeps the log the way the app will: start it on a new run, add to it after.
function step(played: Played, action: GameAction): Played {
  const state = gameReducer(played.state, action)
  if (!shouldLog(action)) return { state, log: played.log }
  if (action.type === 'startTutorial' || action.type === 'startRun') return { state, log: startLog(state, action, BUILD) }
  return { state, log: played.log === null ? null : appendLog(played.log, action, state) }
}

// Sends several actions one after another.
function play(played: Played, ...actions: GameAction[]): Played {
  return actions.reduce(step, played)
}

// Plays the current card fight with the greedy player until it ends.
function playFight(played: Played): Played {
  let p = played
  for (let turn = 0; turn < 40 && p.state.screen === 'fight'; turn++) {
    p = play(p, ...greedyPlays(p.state.fight!).map((uid): GameAction => ({ type: 'playCard', uid })), { type: 'endTurn' })
  }
  return p
}

// Builds a passing result for a challenge.
function passFor(challenge: Challenge): RoundResult {
  return {
    status: 'passed',
    tests: challenge.valueTests.map((_, i) => ({ label: `test ${i + 1}`, passed: true, expected: 'ok', got: 'ok' })),
    behavior: challenge.behaviorChecks.map((c) => ({ kind: c.kind, passed: true })),
    stdout: '',
  }
}

// Starts from the title with a fresh save.
function fromTitle(save = freshSave()): Played {
  return { state: initialGame(save, false), log: null }
}

// Plays a seeded run through its first fight, the report and the reward.
function seededRunPastFirstFight(): Played {
  let p = play(fromTitle(), { type: 'startRun', seed: 'log-seed', difficulty: 'student' }, { type: 'enterRoom', roomId: 'start' })
  p = playFight(p)
  return play(p, { type: 'continue' })
}

// A Storage that keeps values in a Map, and can be told to refuse writes.
function memoryStorage(refuse = false): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => {
      if (refuse) throw new DOMException('full', 'QuotaExceededError')
      map.set(key, value)
    },
  }
}

// Checks a tutorial run played through its first room replays to the very same state.
test('a tutorial run replays to the same state', () => {
  let p = play(fromTitle(), { type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' })
  p = playFight(p)
  expect(p.state.screen).not.toBe('fight')
  expect(replayRun(p.state.save, p.log!)).toEqual(p.state)
})

// Checks a seeded run with a fight, report and reward replays to the same state.
test('a seeded run replays to the same state', () => {
  const p = seededRunPastFirstFight()
  expect(['reward', 'map']).toContain(p.state.screen)
  expect(replayRun(p.state.save, p.log!)).toEqual(p.state)
})

// Checks a typed round replays from its stored result, with the same HP, bounty and screen.
test('a typed round replays from its stored result', () => {
  let p = play(fromTitle(), { type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' })
  p = playFight(p)
  for (let i = 0; i < 5 && p.state.screen !== 'map'; i++) {
    p = play(p, p.state.screen === 'reward' ? { type: 'chooseReward', pick: 'skip' } : { type: 'continue' })
  }
  expect(p.state.screen).toBe('map')
  p = play(p, { type: 'enterRoom', roomId: reachable(p.state)[0] })
  expect(p.state.screen).toBe('typed')
  const id = p.state.typed!.challengeIds[p.state.typed!.index]
  p = play(p, { type: 'typedStart', nowMs: 0 }, { type: 'typedResult', result: passFor(PYTHON_CHALLENGES[id]), nowMs: 4000 })
  const replayed = replayRun(p.state.save, p.log!)
  expect(replayed).toEqual(p.state)
  expect(replayed!.run!.hp).toBe(p.state.run!.hp)
})

// Checks a log whose actions no longer lead to its checkpoint (an older build's run) is refused.
test('replay returns null when the checkpoint does not match', () => {
  const p = seededRunPastFirstFight()
  expect(replayRun(p.state.save, { ...p.log!, check: { ...p.log!.check, hp: p.log!.check.hp + 1 } })).toBeNull()
  expect(replayRun(p.state.save, { ...p.log!, check: { ...p.log!.check, bounty: p.log!.check.bounty + 5 } })).toBeNull()
  const edited = p.log!.actions.map((a) => (a.type === 'enterRoom' ? { ...a, roomId: 'r9z' } : a))
  expect(replayRun(p.state.save, { ...p.log!, actions: edited })).toBeNull()
})

// Checks a run that already ended and banked is never replayed, so Bug Bounty is never banked twice.
test('replay returns null when the save has banked since the run started', () => {
  const p = seededRunPastFirstFight()
  const banked = { ...p.state.save, bankedBounty: p.state.save.bankedBounty + 12 }
  expect(replayRun(banked, p.log!)).toBeNull()
})

// Checks a log that ends on the run end screen is refused, since that run is over and banked.
test('replay returns null for a run that reached its end', () => {
  let p = play(fromTitle(), { type: 'startRun', seed: 'log-loss', difficulty: 'student' }, { type: 'enterRoom', roomId: 'start' })
  for (let turn = 0; turn < 60 && p.state.screen === 'fight'; turn++) p = play(p, { type: 'endTurn' })
  expect(p.state.screen).toBe('runEnd')
  expect(replayRun({ ...p.state.save, bankedBounty: p.log!.bankedAtStart }, p.log!)).toBeNull()
})

// Checks logs with a wrong start, a wrong version or a reducer error are refused.
test('replay returns null for a malformed log', () => {
  const p = seededRunPastFirstFight()
  expect(replayRun(p.state.save, { ...p.log!, actions: p.log!.actions.slice(1) })).toBeNull()
  expect(replayRun(p.state.save, { ...p.log!, version: 2 as 1 })).toBeNull()
  const broken = [...p.log!.actions, { type: 'playCard' } as unknown as GameAction]
  expect(() => replayRun(p.state.save, { ...p.log!, actions: broken })).not.toThrow()
})

// Checks only actions that change the run are logged.
test('settings, saveResult and toTitle are not logged', () => {
  expect(shouldLog({ type: 'settings', patch: { textScale: 1.5 } })).toBe(false)
  expect(shouldLog({ type: 'saveResult', ok: true })).toBe(false)
  expect(shouldLog({ type: 'toTitle' })).toBe(false)
  expect(shouldLog({ type: 'endTurn' })).toBe(true)
  expect(shouldLog({ type: 'startTutorial' })).toBe(true)
})

// Checks the log records the bank at the start of the run and its build.
test('startLog records the build and the bank at the start', () => {
  const save = { ...freshSave(), bankedBounty: 40 }
  const p = play(fromTitle(save), { type: 'startTutorial' })
  expect(p.log).toMatchObject({ version: 1, build: BUILD, bankedAtStart: 40, actions: [{ type: 'startTutorial' }] })
  expect(p.log!.check).toEqual({ screen: 'map', roomId: null, hp: p.state.run!.hp, bounty: 0 })
})

// Checks a log survives a trip through storage unchanged.
test('writeRunLog and readRunLog round trip', () => {
  const storage = memoryStorage()
  const p = seededRunPastFirstFight()
  expect(writeRunLog(storage, p.log!)).toBe(true)
  expect(readRunLog(storage)).toEqual(p.log)
  expect(storage.getItem(RUN_LOG_KEY)).not.toBeNull()
})

// Checks malformed stored data reads as no log.
test('readRunLog rejects malformed data', () => {
  const storage = memoryStorage()
  for (const bad of ['not json', '3', '{"version":1}', '{"version":1,"build":"x","bankedAtStart":0,"actions":"no","check":{}}']) {
    storage.setItem(RUN_LOG_KEY, bad)
    expect(readRunLog(storage)).toBeNull()
  }
  const p = seededRunPastFirstFight()
  storage.setItem(RUN_LOG_KEY, JSON.stringify({ ...p.log!, actions: [...p.log!.actions, { type: 'hack' }] }))
  expect(readRunLog(storage)).toBeNull()
  expect(readRunLog(null)).toBeNull()
})

// Checks a full or missing storage never throws: writes report false and clearing is quiet.
test('storage errors never throw', () => {
  const p = seededRunPastFirstFight()
  expect(writeRunLog(memoryStorage(true), p.log!)).toBe(false)
  expect(writeRunLog(null, p.log!)).toBe(false)
  expect(() => clearRunLog(null)).not.toThrow()
  const storage = memoryStorage()
  writeRunLog(storage, p.log!)
  clearRunLog(storage)
  expect(readRunLog(storage)).toBeNull()
})

// Checks a long run replays fast enough that Continue run feels instant.
test('replaying 500 actions takes under 100 ms', () => {
  const p = seededRunPastFirstFight()
  const padding: GameAction[] = Array.from({ length: 500 - p.log!.actions.length }, () => ({ type: 'rest' }))
  const log = { ...p.log!, actions: [...p.log!.actions, ...padding] }
  const start = performance.now()
  replayRun(p.state.save, log)
  expect(performance.now() - start).toBeLessThan(100)
})
