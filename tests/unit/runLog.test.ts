/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.9
 * Intent: Checks the run log: a run in progress is kept as its own list of actions and played back to the same state after a reload, on either floor, and a log from v0.3.0 (before floor 2) still replays on floor 1 or is dropped, never banked twice; the perks a run starts with are logged in its startRun, buying a perk is never logged and is refused while a run is saved; and Pass on this room is logged and replays after a reload.
 * Decision: The reducer is pure, so replaying the actions is the whole save; these tests play real runs, then replay them, and check every way a log can be stale, broken or already banked returns null instead of a wrong run. Version 1.4 (stage 5, Task 8): a run is three floors long, so a log can be on floor 3, and two logs recorded by v0.4.0 itself (tests/unit/fixtures/runLogV040.ts) are checked: one saved a turn into floor 2's first fight replays and goes on down to floor 3, and one saved on the Hydra's report is dropped whole with the dropped-run note once v0.4.0 banked the run or logged its Continue, never banked twice; one that was never banked replays only to the report, whose Continue now walks down to floor 3. Version 1.5: the Hydra's report check is split in two, named for what each asserts: a banked or past-Continue log is dropped, and an unbanked one replays and goes down to floor 3. Version 1.6 (stage 5, Task 9): askDuck is logged and a replay spends the same ducks, and a v0.4.0 log, which never knew ducks, replays with none. Version 1.7 (stage 5, Task 10 fix): an ask logged with its code is read back and replays with the same code, an ask with no code (as Task 9 logged it) is still read and replays, and an ask whose code isn't text is not read as a run log. Version 1.8 (stage 6, Task 1): two logs exactly as v0.5.0 stored them (tests/unit/fixtures/v050-beginner-full-hint.json and v050-tutorial-full-hint.json, recorded by playing v0.5.0's own reducer, each ending on a full hint bought for 10) still replay to their checkpoints, and the same logs with today's rules marker added would not, which shows the marker is what keeps the old price; a run started with the marker logs it and replays its free hint; and a rules marker that isn't a whole number is not read as a run log. Version 1.9 (stage 6, Task 2): walkthroughSeen is never logged, a walkthrough seen mid-run leaves the log as it was and the run still replays, and a stored log that holds one is not read as a run log.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { DEFAULT_SAVE, writeSave } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import type { Challenge } from '../../src/challenges/types.ts'
import { gameReducer, initialGame, reachable } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import { RULES_VERSION } from '../../src/game/actions.ts'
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
import { appReducer, loadAppState } from '../../src/app/appState.ts'
import { greedyPlays } from '../support/greedyPlayer.ts'
import { V040_FLOOR2_FIGHT_LOG, V040_HYDRA_REPORT_LOG } from './fixtures/runLogV040.ts'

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

// Takes one step of a whole run the way a simple player would: the first room ahead, greedy fights, passing typed rounds, the first reward, rest, and straight through the shop and down the stairs.
function autoStep(p: Played): Played {
  const s = p.state
  if (s.screen === 'map') return play(p, { type: 'enterRoom', roomId: reachable(s)[0] })
  if (s.screen === 'fight') return playFight(p)
  if (s.screen === 'typed') {
    const id = s.typed!.challengeIds[s.typed!.index]
    return play(p, { type: 'typedStart', nowMs: 0 }, { type: 'typedResult', result: passFor(PYTHON_CHALLENGES[id]), nowMs: 1000 })
  }
  if (s.screen === 'reward') return play(p, { type: 'chooseReward', pick: { card: s.offers[0].uid } })
  if (s.screen === 'rest') return play(p, { type: 'rest' })
  if (s.screen === 'betweenFloors') return play(p, { type: 'descend' })
  return play(p, { type: 'continue' })
}

// Plays a seeded run until the stop test is true, logging every action.
function playUntil(seed: string, stop: (s: GameState) => boolean): Played {
  let p = play(fromTitle(), { type: 'startRun', seed, difficulty: 'beginner' })
  for (let guard = 0; guard < 300 && !stop(p.state); guard++) p = autoStep(p)
  expect(stop(p.state)).toBe(true)
  return p
}

// Rewrites a log the way v0.3.0 stored it: the same actions, and a checkpoint with no floor.
function asV030(log: RunLog): RunLog {
  const { floor: _floor, ...check } = log.check
  return { ...log, build: '0.3.0', check }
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
  expect(p.log!.check).toEqual({ screen: 'map', roomId: null, hp: p.state.run!.hp, bounty: 0, floor: 1 })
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

/** A run log exactly as v0.3.0 stored it a moment into a shuffled run's first fight: no floor anywhere. */
const V030_LOG =
  '{"version":1,"build":"0.3.0","bankedAtStart":0,"actions":[{"type":"startRun","seed":"v030-log","difficulty":"student"},{"type":"enterRoom","roomId":"start"}],"check":{"screen":"fight","roomId":"start","hp":40,"bounty":0}}'

// Checks a run log recorded on v0.3.0 in the middle of floor 1 still replays on floor 1 and carries on, its next step logged with the floor.
test('oldRunLogInFloor1StillReplays', () => {
  const storage = memoryStorage()
  storage.setItem(RUN_LOG_KEY, V030_LOG)
  const log = readRunLog(storage)
  expect(log).not.toBeNull()
  const resumed = replayRun(freshSave(), log!)
  expect(resumed!.screen).toBe('fight')
  expect(resumed!.run!.floor).toBe(1)

  const loaded = loadAppState(storage)
  expect(loaded.game.notes).toEqual([])
  let app = appReducer(loaded, { type: 'continueRun' })
  expect(app.game.screen).toBe('fight')
  app = appReducer(app, { type: 'endTurn' })
  expect(app.log!.actions).toHaveLength(3)
  expect(app.log!.check.floor).toBe(1)
  expect(replayRun(app.game.save, app.log!)).toEqual(app.game)

  const longer = asV030(seededRunPastFirstFight().log!)
  const replayed = replayRun(freshSave(), longer)
  expect(replayed).not.toBeNull()
  expect(replayed!.run!.floor).toBe(1)
})

// Checks a v0.3.0 log saved on the floor 1 boss report: if the run was banked it is dropped with the note and the bank stays put; if not, it replays only to the report and Continue goes between floors, banking nothing.
test('oldLogPastTheBossIsDroppedNotBankedTwice', () => {
  const atReport = playUntil('log-boss', (s) => s.screen === 'report' && s.roomId === 'boss')
  const old = asV030(atReport.log!)

  const replayed = replayRun(atReport.state.save, old)
  expect(replayed).not.toBeNull()
  expect(replayed!.screen).toBe('report')
  const onward = gameReducer(replayed!, { type: 'continue' })
  expect(onward.screen).toBe('betweenFloors')
  expect(onward.save.bankedBounty).toBe(atReport.state.save.bankedBounty)

  const bankedByOldBuild = { ...atReport.state.save, bankedBounty: old.bankedAtStart + 37 }
  expect(replayRun(bankedByOldBuild, old)).toBeNull()
  const storage = memoryStorage()
  expect(writeSave(storage, bankedByOldBuild)).toBe(true)
  writeRunLog(storage, old)
  const loaded = loadAppState(storage)
  expect(loaded.game.notes).toEqual(['runDropped'])
  expect(loaded.log).toBeNull()
  expect(loaded.game.save.bankedBounty).toBe(37)
  expect(readRunLog(storage)).toBeNull()

  const pastContinue: RunLog = { ...old, actions: [...old.actions, { type: 'continue' }], check: { ...old.check, screen: 'runEnd' } }
  expect(replayRun(atReport.state.save, pastContinue)).toBeNull()
})

// Checks a run log saved between floors and one saved on floor 2 both replay to the same state, with descend logged.
test('a run between floors and on floor 2 replays', () => {
  expect(shouldLog({ type: 'descend' })).toBe(true)
  const between = playUntil('log-floors', (s) => s.screen === 'betweenFloors')
  expect(between.log!.check).toMatchObject({ screen: 'betweenFloors', floor: 1 })
  expect(replayRun(between.state.save, between.log!)).toEqual(between.state)

  let p = play(between, { type: 'descend' }, { type: 'enterRoom', roomId: 'f2-start' })
  expect(p.state.screen).toBe('fight')
  expect(p.log!.check).toMatchObject({ screen: 'fight', roomId: 'f2-start', floor: 2 })
  expect(replayRun(p.state.save, p.log!)).toEqual(p.state)
  p = playFight(p)
  expect(replayRun(p.state.save, p.log!)).toEqual(p.state)
})

// Checks a log whose checkpoint names a different floor than its actions lead to is refused.
test('replay returns null when the checkpoint floor does not match', () => {
  const between = playUntil('log-floors', (s) => s.screen === 'betweenFloors')
  const p = play(between, { type: 'descend' })
  expect(p.log!.check).toMatchObject({ screen: 'map', roomId: null, floor: 2 })
  expect(replayRun(p.state.save, { ...p.log!, check: { ...p.log!.check, floor: 1 } })).toBeNull()
  expect(replayRun(p.state.save, asV030(p.log!))).toBeNull()
})

// Checks startRun logs the perks it was given, and a replay builds the run from those perks alone: perks the save gains later change nothing about a saved run.
test('startRunRecordsPerksAndReplayIgnoresLaterPurchases', () => {
  const save = { ...freshSave(), perks: ['extraRam' as const] }
  let p = play(fromTitle(save), { type: 'startRun', seed: 'log-perks', difficulty: 'student', perks: ['extraRam'] }, { type: 'enterRoom', roomId: 'start' })
  p = playFight(p)
  expect(p.log!.actions[0]).toEqual({ type: 'startRun', seed: 'log-perks', difficulty: 'student', perks: ['extraRam'] })
  expect(p.state.run!.maxHp).toBe(45)
  const later = { ...save, perks: ['extraRam' as const, 'warmCache' as const, 'cleanBuild' as const, 'linter' as const] }
  const replayed = replayRun(later, p.log!)
  expect(replayed).not.toBeNull()
  expect(replayed!.run).toEqual(p.state.run)
  expect(replayed!.run!.perks).toEqual(['extraRam'])
  const stored = memoryStorage()
  writeRunLog(stored, p.log!)
  expect(readRunLog(stored)).toEqual(p.log)
})

// Checks a startRun with no perks, as every log from before The Repo has, replays with no perks at all.
test('a log whose startRun has no perks replays with none', () => {
  const storage = memoryStorage()
  storage.setItem(RUN_LOG_KEY, V030_LOG)
  const save = { ...freshSave(), perks: ['extraRam' as const, 'warmCache' as const] }
  const resumed = replayRun(save, readRunLog(storage)!)
  expect(resumed!.run).toMatchObject({ hp: 40, maxHp: 40, bounty: 0, startBounty: 0, perks: [] })
})

// Checks a stored log whose startRun names perks that are not a list of known perk ids is not read as a run log.
test('readRunLog rejects a startRun with odd perks', () => {
  const p = play(fromTitle(), { type: 'startRun', seed: 'odd-perks', difficulty: 'student' })
  for (const perks of ['extraRam', ['bogus'], [1], null]) {
    const storage = memoryStorage()
    storage.setItem(RUN_LOG_KEY, JSON.stringify({ ...p.log!, actions: [{ ...p.log!.actions[0], perks }] }))
    expect(readRunLog(storage)).toBeNull()
  }
})

// Checks buying a perk is never logged, and while a run is saved the app refuses it: nothing is spent and the saved run still replays.
test('buyPerkIsNotLogged', () => {
  expect(shouldLog({ type: 'buyPerk', perk: 'linter' })).toBe(false)
  const save = { ...freshSave(), bankedBounty: 200 }
  let app = appReducer({ game: initialGame(save, false), log: null }, { type: 'startRun', seed: 'buy-log', difficulty: 'student', perks: [] })
  app = appReducer(app, { type: 'enterRoom', roomId: 'start' })
  app = appReducer(app, { type: 'toTitle' })
  expect(app.log).not.toBeNull()
  const saved = app.log
  const refused = appReducer(app, { type: 'buyPerk', perk: 'extraRam' })
  expect(refused.log).toBe(saved)
  expect(refused.game.save).toBe(app.game.save)
  expect(refused.game.save.bankedBounty).toBe(200)
  expect(refused.game.notes).toEqual(['perksAfterRun'])
  expect(replayRun(refused.game.save, refused.log!)).not.toBeNull()

  const free = appReducer({ game: initialGame(save, false), log: null }, { type: 'buyPerk', perk: 'extraRam' })
  expect(free.log).toBeNull()
  expect(free.game.save).toMatchObject({ bankedBounty: 140, perks: ['extraRam'] })
  const withBuy = { ...saved!, actions: [...saved!.actions, { type: 'buyPerk', perk: 'extraRam' } as GameAction] }
  const storage = memoryStorage()
  writeRunLog(storage, withBuy)
  expect(readRunLog(storage)).toBeNull()
})

// Checks The Repo with a run saved (Review Focus 3): opening and closing it is never logged, Buy spends nothing, and the saved run still replays after.
test('the repo with a run saved spends nothing and the run still replays', () => {
  expect(shouldLog({ type: 'openRepo' })).toBe(false)
  expect(shouldLog({ type: 'openRepo', tier: 3 })).toBe(false)
  expect(shouldLog({ type: 'closeRepo' })).toBe(false)
  const save = { ...freshSave(), bankedBounty: 200 }
  let app = appReducer({ game: initialGame(save, false), log: null }, { type: 'startRun', seed: 'repo-log', difficulty: 'student', perks: [] })
  app = appReducer(app, { type: 'enterRoom', roomId: 'start' })
  app = appReducer(app, { type: 'toTitle' })
  const saved = app.log
  expect(saved).not.toBeNull()
  let repo = appReducer(app, { type: 'openRepo' })
  expect(repo.game.screen).toBe('repo')
  expect(repo.log).toBe(saved)
  for (const perk of ['extraRam', 'warmCache', 'cleanBuild', 'linter'] as const) repo = appReducer(repo, { type: 'buyPerk', perk })
  expect(repo.game.notes).toEqual(['perksAfterRun'])
  expect(repo.game.save).toBe(app.game.save)
  expect(repo.game.save).toMatchObject({ bankedBounty: 200, perks: [] })
  expect(repo.log).toBe(saved)
  const back = appReducer(repo, { type: 'closeRepo' })
  expect(back.game.screen).toBe('title')
  expect(back.log).toBe(saved)
  const resumed = appReducer(back, { type: 'continueRun' })
  expect(resumed.game.screen).toBe('fight')
  expect(resumed.game).toEqual({ ...replayRun(save, saved!)!, saveFailed: false })
})

// Checks a report's concept link opens The Repo and comes back without touching the log, so a reload there resumes on the report.
test('the repo opened from a report leaves the log on the report', () => {
  let p = play(fromTitle({ ...freshSave(), bankedBounty: 90 }), { type: 'startRun', seed: 'repo-mid', difficulty: 'student' }, { type: 'enterRoom', roomId: 'start' })
  p = playFight(p)
  expect(p.state.screen).toBe('report')
  let app = { game: p.state, log: p.log }
  const log = app.log
  app = appReducer(app, { type: 'openRepo', tier: 1 })
  expect(app.game.screen).toBe('repo')
  expect(app.log).toBe(log)
  app = appReducer(app, { type: 'buyPerk', perk: 'warmCache' })
  expect(app.game.save.bankedBounty).toBe(90)
  expect(replayRun(app.game.save, app.log!)?.screen).toBe('report')
  app = appReducer(app, { type: 'closeRepo' })
  expect(app.game.screen).toBe('report')
  expect(app.log).toBe(log)
})

// Checks a reload right after Pass on this room at a boss (Review Focus 5): the logged pass replays from storage onto the between floors screen with no floor counted, no Bug Bounty and no proof, a pass at the Hydra walks down again with nothing banked, and a pass at the Memory Leak ends the run, clears the log and banks once.
test('passReplaysAfterReload', () => {
  expect(shouldLog({ type: 'passRoom' })).toBe(true)
  const atBoss = playUntil('log-pass', (s) => s.screen === 'typed' && s.roomId === 'boss')
  const before = atBoss.state.run!
  const passed = play(atBoss, { type: 'passRoom' })
  expect(passed.log!.actions.at(-1)).toEqual({ type: 'passRoom' })
  expect(passed.log!.check).toMatchObject({ screen: 'betweenFloors', roomId: 'boss', floor: 1 })

  const storage = memoryStorage()
  expect(writeSave(storage, passed.state.save)).toBe(true)
  expect(writeRunLog(storage, passed.log!)).toBe(true)
  const loaded = loadAppState(storage)
  expect(loaded.log).toEqual(passed.log)
  const resumed = appReducer(loaded, { type: 'continueRun' })
  expect(resumed.game).toEqual({ ...passed.state, saveFailed: false })
  expect(resumed.game.screen).toBe('betweenFloors')
  expect(resumed.game.report).toBeNull()
  expect(resumed.game.run).toMatchObject({ floor: 1, floorsCleared: 0, bounty: before.bounty, provedTiers: before.provedTiers, passedTyped: true })

  let app = appReducer(resumed, { type: 'descend' })
  for (let guard = 0; guard < 300 && !(app.game.screen === 'typed' && app.game.roomId === 'f2-boss'); guard++) {
    const p = autoStep({ state: app.game, log: app.log })
    app = { game: p.state, log: p.log }
  }
  expect(app.game.roomId).toBe('f2-boss')
  const beforeHydra = app.game.run!
  const bankAtStart = app.game.save.bankedBounty
  app = appReducer(app, { type: 'passRoom' })
  expect(app.game.screen).toBe('betweenFloors')
  expect(app.game.run).toMatchObject({ floorsCleared: 0, bounty: beforeHydra.bounty, provedTiers: beforeHydra.provedTiers })
  expect(app.game.save.bankedBounty).toBe(bankAtStart)
  expect(replayRun(app.game.save, app.log!)).toEqual(app.game)
  app = appReducer(app, { type: 'descend' })
  for (let guard = 0; guard < 300 && !(app.game.screen === 'typed' && app.game.roomId === 'f3-boss'); guard++) {
    const p = autoStep({ state: app.game, log: app.log })
    app = { game: p.state, log: p.log }
  }
  expect(app.game.roomId).toBe('f3-boss')
  const beforeLeak = app.game.run!
  app = appReducer(app, { type: 'passRoom' })
  expect(app.game.screen).toBe('runEnd')
  expect(app.game.outcome).toBe('won')
  expect(app.game.run).toMatchObject({ floorsCleared: 0, bounty: beforeLeak.bounty, provedTiers: beforeLeak.provedTiers })
  expect(app.log).toBeNull()
  expect(app.game.banked).toBeGreaterThan(0)
  expect(app.game.save.bankedBounty).toBe(bankAtStart + app.game.banked)

  const after = memoryStorage()
  expect(writeSave(after, app.game.save)).toBe(true)
  writeRunLog(after, passed.log!)
  const reloaded = loadAppState(after)
  expect(reloaded.log).toBeNull()
  expect(reloaded.game.save.bankedBounty).toBe(app.game.save.bankedBounty)
})

// Checks a run log v0.4.0 saved a turn into floor 2's first fight (Review Focus 4): it replays on floor 2, carries on with its next step logged, and goes on down to floor 3 with every step replaying.
test('v04FloorTwoLogReplays', () => {
  const storage = memoryStorage()
  storage.setItem(RUN_LOG_KEY, V040_FLOOR2_FIGHT_LOG)
  const log = readRunLog(storage)
  expect(log).not.toBeNull()
  expect(log!.check).toMatchObject({ screen: 'fight', roomId: 'f2-start', floor: 2 })
  const resumed = replayRun(freshSave(), log!)
  expect(resumed).not.toBeNull()
  expect(resumed!.run!.floor).toBe(2)
  expect(resumed!.run!.ducks).toBe(0)

  const loaded = loadAppState(storage)
  expect(loaded.game.notes).toEqual([])
  let app = appReducer(loaded, { type: 'continueRun' })
  expect(app.game.screen).toBe('fight')
  expect(app.game.roomId).toBe('f2-start')
  for (let guard = 0; guard < 300 && !(app.game.screen === 'map' && app.game.run!.floor === 3); guard++) {
    const p = autoStep({ state: app.game, log: app.log })
    app = { game: p.state, log: p.log }
  }
  expect(app.game.run).toMatchObject({ floor: 3, floorsCleared: 2 })
  expect(app.log!.check).toMatchObject({ screen: 'map', roomId: null, floor: 3 })
  expect(replayRun(app.game.save, app.log!)).toEqual(app.game)
})

// Checks a run log v0.4.0 saved on the Hydra's report (Review Focus 4) is dropped whole with the dropped-run note once v0.4.0 banked the run, with the bank left put, and is refused once it went on past the Hydra's Continue.
test('a v0.4.0 Hydra report log that was banked or went past Continue is dropped', () => {
  const old = JSON.parse(V040_HYDRA_REPORT_LOG) as RunLog
  expect(old.check).toMatchObject({ screen: 'report', roomId: 'f2-boss', floor: 2 })

  const bankedByOldBuild = { ...freshSave(), bankedBounty: old.bankedAtStart + 140 }
  expect(replayRun(bankedByOldBuild, old)).toBeNull()
  const storage = memoryStorage()
  expect(writeSave(storage, bankedByOldBuild)).toBe(true)
  storage.setItem(RUN_LOG_KEY, V040_HYDRA_REPORT_LOG)
  const loaded = loadAppState(storage)
  expect(loaded.game.notes).toEqual(['runDropped'])
  expect(loaded.log).toBeNull()
  expect(loaded.game.screen).toBe('title')
  expect(loaded.game.save.bankedBounty).toBe(140)
  expect(readRunLog(storage)).toBeNull()

  const pastContinue: RunLog = { ...old, actions: [...old.actions, { type: 'continue' }], check: { ...old.check, screen: 'runEnd' } }
  expect(replayRun(freshSave(), pastContinue)).toBeNull()
  const unbankedStorage = memoryStorage()
  unbankedStorage.setItem(RUN_LOG_KEY, JSON.stringify(pastContinue))
  expect(loadAppState(unbankedStorage).game.notes).toEqual(['runDropped'])
})

// Checks a run log v0.4.0 saved on the Hydra's report and never banked replays only to the report, whose Continue walks down to floor 3 banking nothing.
test('an unbanked v0.4.0 Hydra report log replays and its Continue goes down to floor 3', () => {
  const old = JSON.parse(V040_HYDRA_REPORT_LOG) as RunLog
  expect(old.check).toMatchObject({ screen: 'report', roomId: 'f2-boss', floor: 2 })
  const replayed = replayRun(freshSave(), old)
  expect(replayed).not.toBeNull()
  expect(replayed!.screen).toBe('report')
  const onward = gameReducer(replayed!, { type: 'continue' })
  expect(onward.screen).toBe('betweenFloors')
  expect(onward.run).toMatchObject({ floor: 2, floorsCleared: 2 })
  expect(onward.save.bankedBounty).toBe(0)
})

// Checks a log saved on floor 3 is read back and replays, with floor 3 in its checkpoint.
test('a run on floor 3 replays', () => {
  let p = playUntil('log-floor-3', (s) => s.screen === 'map' && s.run!.floor === 3)
  p = play(p, { type: 'enterRoom', roomId: 'f3-start' })
  expect(p.log!.check).toMatchObject({ screen: 'fight', roomId: 'f3-start', floor: 3 })
  const storage = memoryStorage()
  expect(writeRunLog(storage, p.log!)).toBe(true)
  const read = readRunLog(storage)
  expect(read).toEqual(p.log)
  expect(replayRun(p.state.save, read!)).toEqual(p.state)
})

// Checks askDuck is logged and a reload replays it: the tutorial's free duck is spent on a failed run and stays spent.
test('askDuckReplays', () => {
  expect(shouldLog({ type: 'askDuck' })).toBe(true)
  let p = play(fromTitle(), { type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' })
  p = playFight(p)
  for (let i = 0; i < 5 && p.state.screen !== 'map'; i++) {
    p = play(p, p.state.screen === 'reward' ? { type: 'chooseReward', pick: 'skip' } : { type: 'continue' })
  }
  p = play(p, { type: 'enterRoom', roomId: reachable(p.state)[0] })
  expect(p.state.screen).toBe('typed')
  expect(p.state.run!.ducks).toBe(1)
  const challenge = PYTHON_CHALLENGES[p.state.typed!.challengeIds[0]]
  const pass = passFor(challenge)
  const failed: RoundResult = { ...pass, status: 'failed', tests: pass.tests.map((t, i) => (i === 0 ? { ...t, passed: false, got: 'no' } : t)) }
  p = play(p, { type: 'typedStart', nowMs: 0 }, { type: 'typedResult', result: failed, nowMs: 1000 }, { type: 'askDuck' })
  expect(p.state.run!.ducks).toBe(0)
  expect(p.log!.actions.at(-1)).toEqual({ type: 'askDuck' })
  const replayed = replayRun(p.state.save, p.log!)
  expect(replayed).toEqual(p.state)
  expect(replayed!.run!.ducks).toBe(0)
  expect(replayed!.typed!.duckAsked).toBe(true)
})

// Checks an ask logged with its run's code is read back and replays with that code, an older ask with no code still replays, and a code that isn't text is refused.
test('askDuckWithCodeReplays', () => {
  let p = play(fromTitle(), { type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' })
  p = playFight(p)
  for (let i = 0; i < 5 && p.state.screen !== 'map'; i++) {
    p = play(p, p.state.screen === 'reward' ? { type: 'chooseReward', pick: 'skip' } : { type: 'continue' })
  }
  p = play(p, { type: 'enterRoom', roomId: reachable(p.state)[0] })
  const pass = passFor(PYTHON_CHALLENGES[p.state.typed!.challengeIds[0]])
  const failed: RoundResult = { ...pass, status: 'failed', tests: pass.tests.map((t, i) => (i === 0 ? { ...t, passed: false, got: 'no' } : t)) }
  const before = play(p, { type: 'typedStart', nowMs: 0 }, { type: 'typedResult', result: failed, nowMs: 1000 })
  const withCode = play(before, { type: 'askDuck', code: 'def f():\n    return 1' })
  const storage = memoryStorage()
  expect(writeRunLog(storage, withCode.log!)).toBe(true)
  const read = readRunLog(storage)
  expect(read!.actions.at(-1)).toEqual({ type: 'askDuck', code: 'def f():\n    return 1' })
  const replayed = replayRun(withCode.state.save, read!)
  expect(replayed).toEqual(withCode.state)
  expect(replayed!.typed!.duckCode).toBe('def f():\n    return 1')
  const older = play(before, { type: 'askDuck' })
  const oldStorage = memoryStorage()
  writeRunLog(oldStorage, older.log!)
  const oldReplay = replayRun(older.state.save, readRunLog(oldStorage)!)
  expect(oldReplay!.run!.ducks).toBe(0)
  expect(oldReplay!.typed!.duckAsked).toBe(true)
  expect(oldReplay!.typed!.duckCode).toBeUndefined()
  for (const code of [3, null, ['x']]) {
    const bad = memoryStorage()
    bad.setItem(RUN_LOG_KEY, JSON.stringify({ ...withCode.log!, actions: [...withCode.log!.actions.slice(0, -1), { type: 'askDuck', code }] }))
    expect(readRunLog(bad)).toBeNull()
  }
})

// Reads a stored run log fixture as the text localStorage would hold.
function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
}

// Checks a run log v0.5.0 stored mid-run on Beginner, after buying the full hint for 10, still replays to its checkpoint (Review Focus 1), and only because a log with no rules marker keeps the old price.
test('v0.5.0 Beginner log with a bought full hint replays to its checkpoint', () => {
  const storage = memoryStorage()
  storage.setItem(RUN_LOG_KEY, fixture('v050-beginner-full-hint.json'))
  const log = readRunLog(storage)
  expect(log).not.toBeNull()
  expect(log!.actions[0]).toMatchObject({ type: 'startRun', difficulty: 'beginner' })
  expect(log!.actions[0]).not.toHaveProperty('rules')
  expect(log!.actions.at(-1)).toEqual({ type: 'useHint', kind: 'full' })
  const replayed = replayRun(freshSave(), log!)
  expect(replayed).not.toBeNull()
  expect(replayed!.screen).toBe('typed')
  expect(replayed!.typed!.hints.full).toBe(true)
  expect(replayed!.run!.bounty).toBe(log!.check.bounty)

  const loaded = loadAppState(storage)
  expect(loaded.game.notes).toEqual([])
  expect(loaded.log).not.toBeNull()

  const marked = { ...log!, actions: [{ ...log!.actions[0], rules: RULES_VERSION } as GameAction, ...log!.actions.slice(1)] }
  expect(replayRun(freshSave(), marked)).toBeNull()
})

// Checks a first-day log v0.5.0 stored after buying the full hint for 10 still replays to its checkpoint.
test('v0.5.0 first-day log with a bought full hint replays to its checkpoint', () => {
  const storage = memoryStorage()
  storage.setItem(RUN_LOG_KEY, fixture('v050-tutorial-full-hint.json'))
  const log = readRunLog(storage)
  expect(log).not.toBeNull()
  expect(log!.actions[0]).toEqual({ type: 'startTutorial' })
  expect(log!.actions.at(-1)).toEqual({ type: 'useHint', kind: 'full' })
  const replayed = replayRun(freshSave(), log!)
  expect(replayed).not.toBeNull()
  expect(replayed!.screen).toBe('typed')
  expect(replayed!.typed!.hints.full).toBe(true)
  expect(replayed!.run!.bounty).toBe(log!.check.bounty)
  const marked = { ...log!, actions: [{ type: 'startTutorial', rules: RULES_VERSION } as GameAction, ...log!.actions.slice(1)] }
  expect(replayRun(freshSave(), marked)).toBeNull()
})

// Checks a new run logs its rules marker, and a free full hint replays from storage at no cost.
test('a run started with the rules marker logs it and replays its free full hint', () => {
  let p = play(fromTitle(), { type: 'startTutorial', rules: RULES_VERSION }, { type: 'enterRoom', roomId: 'tut-moth' })
  p = playFight(p)
  for (let i = 0; i < 5 && p.state.screen !== 'map'; i++) {
    p = play(p, p.state.screen === 'reward' ? { type: 'chooseReward', pick: 'skip' } : { type: 'continue' })
  }
  const before = play(p, { type: 'enterRoom', roomId: reachable(p.state)[0] }, { type: 'typedStart', nowMs: 0 })
  const after = play(before, { type: 'useHint', kind: 'full' })
  expect(after.state.run!.bounty).toBe(before.state.run!.bounty)
  expect(after.log!.actions[0]).toEqual({ type: 'startTutorial', rules: RULES_VERSION })
  const storage = memoryStorage()
  writeRunLog(storage, after.log!)
  expect(replayRun(after.state.save, readRunLog(storage)!)).toEqual(after.state)
})

// Checks a stored log whose rules marker is not a whole number is not read as a run log.
test('a log whose rules is not a whole number is refused', () => {
  const p = play(fromTitle(), { type: 'startRun', seed: 'odd-rules', difficulty: 'beginner', rules: RULES_VERSION })
  const good = memoryStorage()
  good.setItem(RUN_LOG_KEY, JSON.stringify(p.log!))
  expect(readRunLog(good)).toEqual(p.log)
  for (const rules of [1.5, '2', null, -1, true]) {
    for (const first of [p.log!.actions[0], { type: 'startTutorial' }]) {
      const storage = memoryStorage()
      storage.setItem(RUN_LOG_KEY, JSON.stringify({ ...p.log!, actions: [{ ...first, rules }] }))
      expect(readRunLog(storage)).toBeNull()
    }
  }
})

// Checks seeing a walkthrough is not a run move: it is never logged, a walkthrough seen mid-run leaves the log alone and the run still replays to the same place, and a stored log holding one is not read as a run log.
test('walkthroughSeen is not logged', () => {
  expect(shouldLog({ type: 'walkthroughSeen', tier: 4 })).toBe(false)
  const started = appReducer(loadAppState(memoryStorage()), { type: 'startRun', seed: 'walkthrough-log', difficulty: 'beginner', rules: RULES_VERSION })
  const seen = appReducer(started, { type: 'walkthroughSeen', tier: 4 })
  expect(seen.game.save.walkthroughsSeen).toEqual([4])
  expect(seen.log).toBe(started.log)
  const resumed = replayRun(seen.game.save, seen.log!)
  expect(resumed).not.toBeNull()
  expect(resumed!.run).toEqual(seen.game.run)
  expect(resumed!.screen).toBe(seen.game.screen)
  const storage = memoryStorage()
  storage.setItem(RUN_LOG_KEY, JSON.stringify({ ...started.log!, actions: [...started.log!.actions, { type: 'walkthroughSeen', tier: 4 }] }))
  expect(readRunLog(storage)).toBeNull()
})
