/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 2.6
 * Intent: Checks the game flow from the title to the end of a run: entering rooms, card fights, typed rounds, reports, rewards, the shop, rest, the walk down between floors, floor 2 and the Hydra, floor 3 and the Memory Leak, banking, settings, the perks a run starts with and buying them, and passing a typed room in a browser that can't run Python.
 * Decision: The flow is one pure reducer, so whole runs are played here in Node with scripted actions: card fights by the shared greedy player, typed rounds by hand-built passing or failing results. Version 1.5 (stage 5): the reducer reads only the words-free rules table, so the challenge words stay out of the first screen; a test reads the source to hold that. Version 1.6 (stage 5, Task 7): The Repo opens at tier 7, so a floor 3 report's concept link lands on the Deeper card; 8 is refused. Version 1.7 (stage 5, Task 8): a shuffled run is three floors long. Continue from the Hydra's report opens the between floors screen with floor 2 counted, descend builds floor 3 from the run's seed forked with floor:3, and beating the Memory Leak ends the run won with three floors cleared; a passed Hydra or Memory Leak moves on without counting its floor, and the between floors screen knows whether the boss behind it was passed. Version 1.8: the three-floor run's seed carries a note that it was picked for this simple player, and that balance across seeds lives in balance.test.ts. Version 1.9 (stage 5, Task 9): the Rubber Duck. The tutorial starts with one and a shuffled run with none, the shop sells them up to three, askDuck spends one only after a failed run that isn't a timeout or a blocked import and only once per run, never touching the no-hints bonus, and ducks never reach the bank or the save. Version 2.0 (stage 5, Task 10 fix): an ask carries the code its run was sent with and the typed fight keeps it, an ask with no code (an older log's) still spends its duck and keeps no code, and the next result clears it. Version 2.1 (stage 5, Task 12 fix round 1): floor 3's tuned numbers: the Leak's misses cost 4, 5, 6, and floor 3's Imp and Rats are fought at floor 2 strength. Version 2.2 (stage 6, Task 1): a new Beginner run (started with the rules marker) opens the full hint for nothing, even with no Bug Bounty, and still loses the no-hints bonus; Student pays 10; a start with no marker, as an older log holds, pays 10 on Beginner; and the first day's full hint is free with rules 2 and costs 10 without. Version 2.3 (stage 6, Task 2): walkthroughSeen adds a concept tier to the save's walkthroughsSeen once, kept sorted, on any screen and mid-run without touching the run; a tier outside 1 to 7 or one already seen returns the same state, and the list outlives the run's end. Version 2.4 (stage 6, Task 10): every floor 3 typed room, its elite as well as the Memory Leak, charges a miss its missCost in HP, the guard the balance player's floor 3 misses lean on. Version 2.5 (stage 6, Task 11): a typed miss that takes the last HP holds the round, lost, at HP 0 with nothing more to play, hint or pass, and Continue then ends the run, so every typed loss here sends Continue after it. Version 2.6 (stage 6, Task 11 fix round 1): tiersProvedThisRun gives the run's own tiers mid-run, adds the first day's on its last report and in The Repo opened from it, leaves them out after a passed typed room, and gives none once the run is over.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'
import type { Challenge } from '../../src/challenges/types.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import { SHOP_PRICES, rewardOffers } from '../../src/core/rewards.ts'
import { BUGS, toughen } from '../../src/core/bugs.ts'
import type { BugId } from '../../src/core/bugs.ts'
import { generateFloor } from '../../src/core/floor.ts'
import { createRng } from '../../src/core/rng.ts'
import { TUTORIAL_SEED, bugForFight, fightAfterTurn, gameReducer, initialGame, reachable, tiersProvedThisRun } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import { RULES_VERSION } from '../../src/game/actions.ts'
import type { GameAction } from '../../src/game/actions.ts'
import { greedyPlays } from '../support/greedyPlayer.ts'
import { cardFace } from '../../src/core/cardText.ts'
import { missCost } from '../../src/core/typedFight.ts'

const TURN_LIMIT = 40

// Makes a fresh save that shares nothing with the frozen default.
function freshSave(): SaveData {
  return structuredClone({ ...DEFAULT_SAVE, provedTiers: [...DEFAULT_SAVE.provedTiers], settings: { ...DEFAULT_SAVE.settings } })
}

// Sends actions one after another and returns the last state.
function send(state: GameState, ...actions: GameAction[]): GameState {
  return actions.reduce(gameReducer, state)
}

// Builds a result where every value test and behavior check of a challenge passed.
function passFor(challenge: Challenge): RoundResult {
  return {
    status: 'passed',
    tests: challenge.valueTests.map((_, i) => ({ label: `test ${i + 1}`, passed: true, expected: 'ok', got: 'ok' })),
    behavior: challenge.behaviorChecks.map((c) => ({ kind: c.kind, passed: true })),
    stdout: '',
  }
}

// Builds a result where the first value test failed.
function failFor(challenge: Challenge): RoundResult {
  const pass = passFor(challenge)
  return { ...pass, status: 'failed', tests: pass.tests.map((t, i) => (i === 0 ? { ...t, passed: false, got: 'no' } : t)) }
}

// Plays the current card fight with the greedy player until it ends.
function playCardFight(state: GameState): GameState {
  let s = state
  for (let turn = 0; turn < TURN_LIMIT && s.screen === 'fight'; turn++) {
    const plays = greedyPlays(s.fight!)
    s = send(s, ...plays.map((uid): GameAction => ({ type: 'playCard', uid })), { type: 'endTurn' })
  }
  return s
}

// Passes every challenge in the current typed room, one second apart.
function passTypedRoom(state: GameState): GameState {
  let s = send(state, { type: 'typedStart', nowMs: 0 })
  for (let step = 1; s.screen === 'typed'; step++) {
    const id = s.typed!.challengeIds[s.typed!.index]
    s = send(s, { type: 'typedResult', result: passFor(PYTHON_CHALLENGES[id]), nowMs: step * 1000 })
  }
  return s
}

// Starts a seeded run and stands it on the map just before the boss, the way a player would after row 3.
function beforeBoss(seed = 'flow-boss', run?: Partial<NonNullable<GameState['run']>>): GameState {
  const s = send(initialGame(freshSave(), false), { type: 'startRun', seed, difficulty: 'beginner' })
  return { ...s, roomId: 'r3a', visited: ['start', 'r1a', 'r2a', 'r3a'], run: { ...s.run!, ...run } }
}

// Wins the floor 1 boss of a seeded run and stands on the between floors screen.
function betweenFloors(seed = 'flow-floors', run?: Partial<NonNullable<GameState['run']>>): GameState {
  return send(passTypedRoom(send(beforeBoss(seed, run), { type: 'enterRoom', roomId: 'boss' })), { type: 'continue' })
}

// Goes down from the between floors screen and stands on floor 2's map with nothing entered yet.
function onFloor2(seed = 'flow-floors', run?: Partial<NonNullable<GameState['run']>>): GameState {
  return send(betweenFloors(seed, run), { type: 'descend' })
}

// Stands on floor 2 in the room that leads to the Hydra, the way a player would after floor 2's row 3.
function beforeHydra(seed = 'flow-hydra', run?: Partial<NonNullable<GameState['run']>>): GameState {
  const s = onFloor2(seed)
  const parent = s.floor!.rooms.find((r) => r.next.includes('f2-boss'))!
  return { ...s, roomId: parent.id, visited: ['f2-start', parent.id], run: { ...s.run!, ...run } }
}

// Beats the Hydra of a seeded run and stands on the between floors screen above floor 3.
function betweenFloors2(seed = 'flow-floors-3', run?: Partial<NonNullable<GameState['run']>>): GameState {
  const s = send(passTypedRoom(send(beforeHydra(seed), { type: 'enterRoom', roomId: 'f2-boss' })), { type: 'continue' })
  return { ...s, run: { ...s.run!, ...run } }
}

// Goes down from floor 2 and stands on floor 3's map with nothing entered yet.
function onFloor3(seed = 'flow-floors-3', run?: Partial<NonNullable<GameState['run']>>): GameState {
  return send(betweenFloors2(seed, run), { type: 'descend' })
}

// Stands on floor 3 in the room that leads to the Memory Leak, the way a player would after floor 3's row 3.
function beforeLeak(seed = 'flow-leak', run?: Partial<NonNullable<GameState['run']>>): GameState {
  const s = onFloor3(seed)
  const parent = s.floor!.rooms.find((r) => r.next.includes('f3-boss'))!
  return { ...s, roomId: parent.id, visited: ['f3-start', parent.id], run: { ...s.run!, ...run } }
}

// Stands on floor 2 in front of one room, with the start room leading straight to it.
function inFrontOf(s: GameState, roomId: string): GameState {
  const rooms = s.floor!.rooms.map((r) => (r.id === 'f2-start' ? { ...r, next: [roomId] } : r))
  return { ...s, floor: { ...s.floor!, rooms }, roomId: 'f2-start', visited: ['f2-start'] }
}

// Checks the title screen has no run, floor or fight yet.
test('title starts with no run', () => {
  const s = initialGame(freshSave(), false)
  expect(s.screen).toBe('title')
  expect(s.run).toBeNull()
  expect(s.floor).toBeNull()
  expect(s.fight).toBeNull()
  expect(s.typed).toBeNull()
  expect(reachable(s)).toEqual([])
})

// Checks the save-failed flag the app loaded with is kept.
test('initialGame keeps the save and its failed flag', () => {
  const save = freshSave()
  const s = initialGame(save, true)
  expect(s.save).toEqual(save)
  expect(s.saveFailed).toBe(true)
})

// Checks the tutorial opens on its map, on Beginner with the fixed seed, with only the moth room to enter.
test('startTutorial opens the moth fight room ready to enter', () => {
  const s = send(initialGame(freshSave(), false), { type: 'startTutorial' })
  expect(s.screen).toBe('map')
  expect(s.tutorial).toBe(true)
  expect(s.run!.seed).toBe(TUTORIAL_SEED)
  expect(TUTORIAL_SEED).toBe('first-day')
  expect(s.run!.difficulty).toBe('beginner')
  expect(reachable(s)).toEqual(['tut-moth'])
})

// Checks the map refuses a room the player cannot walk to yet.
test('enterRoom refuses a room that is not reachable', () => {
  const s = send(initialGame(freshSave(), false), { type: 'startTutorial' })
  expect(gameReducer(s, { type: 'enterRoom', roomId: 'tut-t1' })).toBe(s)
  expect(gameReducer(s, { type: 'enterRoom', roomId: 'nowhere' })).toBe(s)
})

// Checks the whole tutorial can be played start to finish and proves the three tiers.
test('the whole tutorial plays to a win with scripted actions and proves tiers 1, 2 and 3', () => {
  let s = send(initialGame(freshSave(), false), { type: 'startTutorial' })
  for (let guard = 0; guard < 50 && s.screen !== 'runEnd'; guard++) {
    if (s.screen === 'map') s = send(s, { type: 'enterRoom', roomId: reachable(s)[0] })
    else if (s.screen === 'fight') s = playCardFight(s)
    else if (s.screen === 'typed') s = passTypedRoom(s)
    else if (s.screen === 'report') s = send(s, { type: 'continue' })
    else if (s.screen === 'reward') s = send(s, { type: 'chooseReward', pick: { card: s.offers[0].uid } })
    else if (s.screen === 'rest') s = send(s, { type: 'rest' })
    else throw new Error(`Unexpected screen ${s.screen}`)
  }
  expect(s.screen).toBe('runEnd')
  expect(s.outcome).toBe('won')
  expect(s.save.provedTiers).toEqual([1, 2, 3])
  expect(s.visited).toEqual(['tut-moth', 'tut-t1', 'tut-beetle', 'tut-t2', 'tut-t3', 'tut-rest', 'boss'])
})

// Checks a tutorial typed room goes straight back to the map with no report, pay or reward.
test('a tutorial typed room returns to the map when its note is solved', () => {
  let s = send(initialGame(freshSave(), false), { type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' })
  s = playCardFight(s)
  s = send(s, { type: 'continue' })
  s = send(s, { type: 'chooseReward', pick: 'skip' }, { type: 'enterRoom', roomId: 'tut-t1' })
  expect(s.screen).toBe('typed')
  expect(s.typed!.speaker).toBe('seniorDev')
  const bounty = s.run!.bounty
  s = passTypedRoom(s)
  expect(s.screen).toBe('map')
  expect(s.run!.bounty).toBe(bounty)
  expect(reachable(s)).toEqual(['tut-beetle'])
})

// Checks the same seed builds the same floor and deals the same first hand.
test('a seeded run gives the same floor and the same first hand for the same seed', () => {
  // Starts a student run on the shared seed and enters its first room.
  const start = (): GameState =>
    send(initialGame(freshSave(), false), { type: 'startRun', seed: 'same-seed', difficulty: 'student' }, { type: 'enterRoom', roomId: 'start' })
  const a = start()
  const b = start()
  expect(a.floor).toEqual(b.floor)
  expect(a.fight!.hand.map((c) => c.uid)).toEqual(b.fight!.hand.map((c) => c.uid))
  const other = send(initialGame(freshSave(), false), { type: 'startRun', seed: 'other-seed', difficulty: 'student' })
  expect(other.floor).not.toEqual(a.floor)
})

// Checks a won start fight reports 10 Bug Bounty and then offers 3 different cards.
test('winning a normal fight pays 10 and offers 3 cards', () => {
  let s = send(initialGame(freshSave(), false), { type: 'startRun', seed: 'flow-fight', difficulty: 'beginner' }, { type: 'enterRoom', roomId: 'start' })
  expect(s.screen).toBe('fight')
  s = playCardFight(s)
  expect(s.screen).toBe('report')
  expect(s.report!.bounty).toBe(10)
  expect(s.report!.provedTiers).toEqual([])
  expect(s.report!.bonuses).toEqual([])
  expect(s.run!.bounty).toBe(10)
  expect(s.run!.hp).toBe(s.fight!.player.hp)
  s = send(s, { type: 'continue' })
  expect(s.screen).toBe('reward')
  expect(s.offers).toHaveLength(3)
  expect(new Set(s.offers.map((c) => c.uid)).size).toBe(3)
  const deckSize = s.run!.deck.length
  s = send(s, { type: 'chooseReward', pick: { card: s.offers[1].uid } })
  expect(s.screen).toBe('map')
  expect(s.run!.deck).toHaveLength(deckSize + 1)
  expect(s.offers).toEqual([])
  expect(reachable(s)).toEqual(s.floor!.rooms.find((r) => r.id === 'start')!.next)
})

// Checks beating the floor 1 boss in a shuffled run pays boss Bug Bounty, proves tiers 2 and 3, then goes between floors with one floor cleared and nothing banked yet.
test('winningFloor1BossInAShuffledRunGoesBetweenFloors', () => {
  let s = send(beforeBoss(), { type: 'enterRoom', roomId: 'boss' })
  expect(s.screen).toBe('typed')
  expect(s.typed!.speaker).toBe('logicBomb')
  s = passTypedRoom(s)
  expect(s.screen).toBe('report')
  expect(s.report).toEqual({ bugId: 'logicBomb', bounty: 45, provedTiers: [2, 3], bonuses: ['noHints', 'firstTry', 'fast'] })
  s = send(s, { type: 'continue' })
  expect(s.screen).toBe('betweenFloors')
  expect(s.outcome).toBeNull()
  expect(s.run!.floorsCleared).toBe(1)
  expect(s.run!.floor).toBe(1)
  expect(s.run!.bounty).toBe(45)
  expect(s.report).toBeNull()
  expect(s.typed).toBeNull()
  expect(s.banked).toBe(0)
  expect(s.save.bankedBounty).toBe(0)
  expect(s.save.provedTiers).toEqual([])
  expect(send(s, { type: 'continue' })).toBe(s)
  expect(send(s, { type: 'rest' })).toBe(s)
})

// Checks a fatal wrong answer holds the typed round on its result with the run's HP at 0, where nothing more can be played or bought, and Continue then ends the run lost and banks half of the Bug Bounty on Beginner.
test('losing at 0 HP holds the round on its result, then Continue ends the run lost and banks 50% on Beginner', () => {
  let s = send(beforeBoss('flow-lose', { hp: 5, bounty: 21 }), { type: 'enterRoom', roomId: 'boss' }, { type: 'typedStart', nowMs: 0 })
  s = send(s, { type: 'typedResult', result: failFor(PYTHON_CHALLENGES['bomb-1']), nowMs: 1000 })
  expect(s.screen).toBe('typed')
  expect(s.typed!.status).toBe('lost')
  expect(s.typed!.last!.status).toBe('failed')
  expect(s.run!.hp).toBe(0)
  expect(s.save.bankedBounty).toBe(0)
  expect(send(s, { type: 'typedResult', result: failFor(PYTHON_CHALLENGES['bomb-1']), nowMs: 2000 })).toBe(s)
  expect(send(s, { type: 'useHint', kind: 'full' })).toBe(s)
  expect(send(s, { type: 'passRoom' })).toBe(s)
  s = send(s, { type: 'continue' })
  expect(s.screen).toBe('runEnd')
  expect(s.outcome).toBe('lost')
  expect(s.run!.hp).toBe(0)
  expect(s.run!.floorsCleared).toBe(0)
  expect(s.banked).toBe(10)
  expect(s.save.bankedBounty).toBe(10)
  expect(s.typed).toBeNull()
})

// Checks pressing Continue again after the run ended never banks a second time.
test('run end adds to save.bankedBounty once even if continue is sent twice', () => {
  let s = send(beforeBoss('flow-twice', { hp: 5, bounty: 10 }), { type: 'enterRoom', roomId: 'boss' }, { type: 'typedStart', nowMs: 0 })
  s = send(s, { type: 'typedResult', result: failFor(PYTHON_CHALLENGES['bomb-1']), nowMs: 1000 }, { type: 'continue' })
  expect(s.screen).toBe('runEnd')
  const banked = s.save.bankedBounty
  expect(banked).toBeGreaterThan(0)
  s = send(s, { type: 'continue' }, { type: 'continue' }, { type: 'continue' })
  expect(s.screen).toBe('title')
  expect(s.save.bankedBounty).toBe(banked)
})

// Checks a wrong answer costs HP but keeps the round going.
test('a failed typed round costs HP and stays on the round', () => {
  let s = send(beforeBoss(), { type: 'enterRoom', roomId: 'boss' }, { type: 'typedStart', nowMs: 0 })
  s = send(s, { type: 'typedResult', result: failFor(PYTHON_CHALLENGES['bomb-1']), nowMs: 1000 })
  expect(s.screen).toBe('typed')
  expect(s.run!.hp).toBe(34)
  expect(s.typed!.playerHp).toBe(34)
})

// Checks the full hint is refused with a note when the player has less than 10 Bug Bounty.
test('a full hint with 9 Bug Bounty is refused and adds notEnoughBounty', () => {
  const s = send(beforeBoss('flow-hint', { bounty: 9 }), { type: 'enterRoom', roomId: 'boss' })
  const out = send(s, { type: 'useHint', kind: 'full' })
  expect(out.notes).toEqual(['notEnoughBounty'])
  expect(out.typed!.hints.full).toBe(false)
  expect(out.run!.bounty).toBe(9)
})

// Checks the full hint costs 10 Bug Bounty once, and the syntax hint is free.
test('a full hint with 10 Bug Bounty costs 10 and the syntax hint is free', () => {
  let s = send(beforeBoss('flow-hint', { bounty: 10 }), { type: 'enterRoom', roomId: 'boss' })
  s = send(s, { type: 'useHint', kind: 'syntax' })
  expect(s.run!.bounty).toBe(10)
  s = send(s, { type: 'useHint', kind: 'full' }, { type: 'useHint', kind: 'full' })
  expect(s.typed!.hints.full).toBe(true)
  expect(s.run!.bounty).toBe(0)
  expect(s.notes).toEqual([])
})

// Starts a seeded run on a difficulty, with or without the rules marker, and stands it in the floor 1 boss room with the Bug Bounty given.
function bossWithRules(difficulty: 'beginner' | 'student', rules: number | undefined, bounty: number): GameState {
  const start: GameAction = rules === undefined ? { type: 'startRun', seed: 'flow-free-hint', difficulty } : { type: 'startRun', seed: 'flow-free-hint', difficulty, rules }
  const s = send(initialGame(freshSave(), false), start)
  const standing = { ...s, roomId: 'r3a', visited: ['start', 'r1a', 'r2a', 'r3a'], run: { ...s.run!, bounty } }
  return send(standing, { type: 'enterRoom', roomId: 'boss' })
}

// Checks a new Beginner run opens the full hint for no Bug Bounty, even with none to spend, and the hint still costs the no-hints bonus.
test('full hint is free on a new Beginner run and still costs the no-hints bonus', () => {
  const s = send(bossWithRules('beginner', RULES_VERSION, 0), { type: 'useHint', kind: 'full' })
  expect(s.typed!.hints.full).toBe(true)
  expect(s.run!.bounty).toBe(0)
  expect(s.notes).toEqual([])
  expect(s.typed!.cleanSoFar.noHints).toBe(false)
  const rich = send(bossWithRules('beginner', RULES_VERSION, 25), { type: 'useHint', kind: 'full' })
  expect(rich.run!.bounty).toBe(25)
})

// Checks Student pays 10 for the full hint on a new run, and is still refused when short.
test('full hint still costs 10 on Student', () => {
  const s = send(bossWithRules('student', RULES_VERSION, 10), { type: 'useHint', kind: 'full' })
  expect(s.typed!.hints.full).toBe(true)
  expect(s.run!.bounty).toBe(0)
  const short = send(bossWithRules('student', RULES_VERSION, 9), { type: 'useHint', kind: 'full' })
  expect(short.notes).toEqual(['notEnoughBounty'])
  expect(short.typed!.hints.full).toBe(false)
})

// Checks a startRun with no rules marker, as every log from before stage 6 holds, charges the old price of 10 on Beginner.
test('a startRun with no rules charges 10 on Beginner', () => {
  const s = send(bossWithRules('beginner', undefined, 10), { type: 'useHint', kind: 'full' })
  expect(s.typed!.hints.full).toBe(true)
  expect(s.run!.bounty).toBe(0)
  const short = send(bossWithRules('beginner', undefined, 9), { type: 'useHint', kind: 'full' })
  expect(short.notes).toEqual(['notEnoughBounty'])
  expect(short.run!.bounty).toBe(9)
})

// Checks the first day's full hint is free when the tutorial starts with the rules marker, and costs 10 when it starts without one.
test("the first day's full hint is free with rules 2 and costs 10 without", () => {
  // Starts the first day and stands it in its first typed room with the Bug Bounty given.
  const firstNote = (start: GameAction, bounty: number): GameState => {
    const s = send(initialGame(freshSave(), false), start)
    const standing = { ...s, roomId: 'tut-moth', visited: ['tut-moth'], run: { ...s.run!, bounty } }
    return send(standing, { type: 'enterRoom', roomId: 'tut-t1' })
  }
  const free = send(firstNote({ type: 'startTutorial', rules: 2 }, 0), { type: 'useHint', kind: 'full' })
  expect(free.screen).toBe('typed')
  expect(free.typed!.hints.full).toBe(true)
  expect(free.run!.bounty).toBe(0)
  expect(free.typed!.cleanSoFar.noHints).toBe(false)
  const refused = send(firstNote({ type: 'startTutorial' }, 0), { type: 'useHint', kind: 'full' })
  expect(refused.notes).toEqual(['notEnoughBounty'])
  const paid = send(firstNote({ type: 'startTutorial' }, 10), { type: 'useHint', kind: 'full' })
  expect(paid.typed!.hints.full).toBe(true)
  expect(paid.run!.bounty).toBe(0)
})

// Checks a turn whose draw shuffled the discard pile back in says so, and only for that turn.
test('an endTurn that reshuffles the discard adds the reshuffled note', () => {
  let s = send(initialGame(freshSave(), false), { type: 'startRun', seed: 'flow-shuffle', difficulty: 'student' }, { type: 'enterRoom', roomId: 'start' })
  s = send(s, { type: 'endTurn' })
  expect(s.notes).toEqual([])
  s = send(s, { type: 'endTurn' })
  expect(s.fight!.status).toBe('playing')
  expect(s.notes).toEqual(['reshuffled'])
  s = send(s, { type: 'endTurn' })
  expect(s.notes).toEqual([])
})

// Checks the shop sells its stock, refuses when short of Bug Bounty, and Continue leaves it.
test('the shop buys, refuses when short and leaves on continue', () => {
  let s = beforeBoss('flow-shop', { bounty: 25 })
  s = { ...s, screen: 'map', roomId: 'start', visited: ['start'] }
  const shopId = s.floor!.rooms.find((r) => r.kind === 'shop')!.id
  s = { ...s, floor: { ...s.floor!, rooms: s.floor!.rooms.map((r) => (r.id === 'start' ? { ...r, next: [shopId] } : r)) } }
  s = send(s, { type: 'enterRoom', roomId: shopId })
  expect(s.screen).toBe('shop')
  expect(s.offers).toHaveLength(3)
  const first = s.offers[0]
  s = send(s, { type: 'shop', buy: { card: first.uid } })
  expect(s.run!.bounty).toBe(25 - SHOP_PRICES.card)
  expect(s.run!.deck.some((c) => c.uid === first.uid)).toBe(true)
  expect(s.offers.some((c) => c.uid === first.uid)).toBe(false)
  s = send(s, { type: 'shop', buy: { card: s.offers[0].uid } })
  expect(s.notes).toEqual(['notEnoughBounty'])
  expect(s.run!.bounty).toBe(5)
  s = send(s, { type: 'continue' })
  expect(s.screen).toBe('map')
})

// Checks resting heals 30% of max HP and returns to the map.
test('rest heals and returns to the map', () => {
  let s = send(initialGame(freshSave(), false), { type: 'startTutorial' })
  s = { ...s, roomId: 'tut-t3', visited: ['tut-moth', 'tut-t1', 'tut-beetle', 'tut-t2', 'tut-t3'], run: { ...s.run!, hp: 20 } }
  s = send(s, { type: 'enterRoom', roomId: 'tut-rest' })
  expect(s.screen).toBe('rest')
  s = send(s, { type: 'rest' })
  expect(s.run!.hp).toBe(32)
  expect(s.screen).toBe('map')
})

// Checks a settings change touches only the setting named.
test('settings patch changes only the named setting', () => {
  const s = initialGame(freshSave(), false)
  const out = send(s, { type: 'settings', patch: { theme: 'afterHours' } })
  expect(out.save.settings).toEqual({ ...s.save.settings, theme: 'afterHours' })
  expect(out.save.bankedBounty).toBe(s.save.bankedBounty)
})

// Checks the app can tell the flow whether its last save write worked.
test('saveResult records whether the save was written', () => {
  const s = initialGame(freshSave(), false)
  expect(send(s, { type: 'saveResult', ok: false }).saveFailed).toBe(true)
  expect(send(s, { type: 'saveResult', ok: false }, { type: 'saveResult', ok: true }).saveFailed).toBe(false)
})

// Checks going to the title clears the run.
test('toTitle leaves the run', () => {
  const s = send(initialGame(freshSave(), false), { type: 'startTutorial' }, { type: 'toTitle' })
  expect(s.screen).toBe('title')
  expect(s.run).toBeNull()
  expect(s.floor).toBeNull()
})

// Checks the reducer always returns new state and leaves what it was given untouched.
test('gameReducer never mutates the state it is given', () => {
  const states: GameState[] = []
  let s = initialGame(freshSave(), false)
  const actions: GameAction[] = [
    { type: 'startRun', seed: 'flow-pure', difficulty: 'beginner' },
    { type: 'enterRoom', roomId: 'start' },
    { type: 'endTurn' },
    { type: 'settings', patch: { textScale: 1.5 } },
  ]
  for (const action of actions) {
    const before = structuredClone(s)
    states.push(s)
    const next = gameReducer(s, action)
    expect(s).toEqual(before)
    s = next
  }
  const boss = send(beforeBoss('flow-pure-boss', { bounty: 20 }), { type: 'enterRoom', roomId: 'boss' })
  const bossBefore = structuredClone(boss)
  send(boss, { type: 'useHint', kind: 'full' }, { type: 'typedResult', result: passFor(PYTHON_CHALLENGES['bomb-1']), nowMs: 1 })
  expect(boss).toEqual(bossBefore)
})

// Checks the End turn preview matches what the reducer then does, and changes nothing by itself.
test('fightAfterTurn previews exactly the fight that endTurn makes', () => {
  let state = send(initialGame(freshSave(), false), { type: 'startTutorial' }, { type: 'enterRoom', roomId: 'tut-moth' })
  const before = state
  const preview = fightAfterTurn(state)!
  expect(state).toBe(before)
  state = send(state, { type: 'endTurn' })
  expect(state.fight).toEqual(preview)
  expect(fightAfterTurn(initialGame(freshSave(), false))).toBeNull()
})

// Checks the plain game flow ignores Continue run; playing a saved run back is the app's job.
test('continueRun changes nothing in the game flow', () => {
  const s = initialGame(freshSave(), false)
  expect(gameReducer(s, { type: 'continueRun' })).toBe(s)
})

// Checks the walk down heals 30% of max HP, builds floor 2 from the run's seed forked with floor:2, and opens its map; descend does nothing anywhere else.
test('descendHealsThirtyPercentAndBuildsFloor2', () => {
  const before = betweenFloors('flow-descend', { hp: 10 })
  const frozen = structuredClone(before)
  const s = send(before, { type: 'descend' })
  expect(before).toEqual(frozen)
  expect(s.screen).toBe('map')
  expect(s.run!.floor).toBe(2)
  expect(s.run!.hp).toBe(22)
  expect(s.run!.floorsCleared).toBe(1)
  expect(s.floor).toEqual(generateFloor(createRng('flow-descend').fork('floor:2'), { rooms: 8, floor: 2 }))
  expect(s.roomId).toBeNull()
  expect(s.visited).toEqual([])
  expect(reachable(s)).toEqual(['f2-start'])
  expect(send(s, { type: 'descend' })).toBe(s)
  const onMap = beforeBoss('flow-descend')
  expect(send(onMap, { type: 'descend' })).toBe(onMap)
  expect(send(initialGame(freshSave(), false), { type: 'descend' }).screen).toBe('title')
})

// Checks the tutorial is still one floor long: beating its Logic Bomb ends the run won, never going between floors.
test('tutorialStillEndsAtTheLogicBomb', () => {
  let s = send(initialGame(freshSave(), false), { type: 'startTutorial' })
  s = { ...s, roomId: 'tut-rest', visited: ['tut-moth', 'tut-t1', 'tut-beetle', 'tut-t2', 'tut-t3', 'tut-rest'] }
  s = passTypedRoom(send(s, { type: 'enterRoom', roomId: 'boss' }))
  expect(s.screen).toBe('report')
  s = send(s, { type: 'continue' })
  expect(s.screen).toBe('runEnd')
  expect(s.outcome).toBe('won')
  expect(s.run!.floor).toBe(1)
  expect(s.run!.floorsCleared).toBe(1)
  expect(s.save.provedTiers).toEqual([1, 2, 3])
})

// Checks Continue from a beaten Hydra's report opens the between floors screen with floor 2 counted, nothing banked yet, and the Hydra's Bug Bounty kept for the run.
test('hydraContinueOpensBetweenFloors', () => {
  let s = send(beforeHydra('flow-hydra', { bounty: 100 }), { type: 'enterRoom', roomId: 'f2-boss' })
  expect(s.screen).toBe('typed')
  expect(s.typed!.speaker).toBe('spaghettiHydra')
  s = passTypedRoom(s)
  expect(s.report!.bounty).toBe(45)
  const bank = s.save.bankedBounty
  s = send(s, { type: 'continue' })
  expect(s.screen).toBe('betweenFloors')
  expect(s.bossPassed).toBe(false)
  expect(s.run).toMatchObject({ floor: 2, floorsCleared: 2, bounty: 145 })
  expect(s.report).toBeNull()
  expect(s.save.bankedBounty).toBe(bank)
  expect(s.banked).toBe(0)
  expect(send(s, { type: 'continue' })).toBe(s)
})

// Checks the walk down from floor 2 heals 30% of max HP and builds floor 3 from the run's seed forked with floor:3, opening its map at f3-start.
test('descendBuildsFloor3FromForkedSeed', () => {
  const before = betweenFloors2('flow-floor3', { hp: 10 })
  const frozen = structuredClone(before)
  const s = send(before, { type: 'descend' })
  expect(before).toEqual(frozen)
  expect(s.screen).toBe('map')
  expect(s.run!.floor).toBe(3)
  expect(s.run!.hp).toBe(22)
  expect(s.run!.floorsCleared).toBe(2)
  expect(s.floor).toEqual(generateFloor(createRng('flow-floor3').fork('floor:3'), { rooms: 8, floor: 3 }))
  expect(s.roomId).toBeNull()
  expect(s.visited).toEqual([])
  expect(reachable(s)).toEqual(['f3-start'])
  expect(send(s, { type: 'descend' })).toBe(s)
})

// Checks beating the Memory Leak ends the run won with three floors cleared, banks the Beginner base plus 30%, and proves tier 7.
test('memoryLeakEndsRunWonWithThreeFloors', () => {
  let s = send(beforeLeak('flow-leak', { bounty: 100 }), { type: 'enterRoom', roomId: 'f3-boss' })
  expect(s.screen).toBe('typed')
  expect(s.typed!.speaker).toBe('memoryLeak')
  expect(s.typed!.challengeIds).toEqual(['leak-1', 'leak-2', 'leak-3'])
  s = passTypedRoom(s)
  expect(s.report).toMatchObject({ bugId: 'memoryLeak', bounty: 45, provedTiers: [7] })
  const bank = s.save.bankedBounty
  s = send(s, { type: 'continue' })
  expect(s.screen).toBe('runEnd')
  expect(s.outcome).toBe('won')
  expect(s.run!.floorsCleared).toBe(3)
  expect(s.banked).toBe(Math.floor((145 * 80) / 100))
  expect(s.save.bankedBounty).toBe(bank + 116)
  expect(s.save.provedTiers).toContain(7)
})

// Checks a passed Memory Leak ends the run won but leaves floor 3 uncounted and tier 7 unproved, banking the base plus 20% for the two floors beaten.
test('passedFloor3BossDoesNotCountTheFloor', () => {
  let s = send(beforeLeak('flow-pass-leak', { bounty: 100 }), { type: 'enterRoom', roomId: 'f3-boss' }, { type: 'passRoom' })
  expect(s.screen).toBe('runEnd')
  expect(s.outcome).toBe('won')
  expect(s.run).toMatchObject({ floor: 3, floorsCleared: 2, bounty: 100, passedTyped: true })
  expect(s.run!.provedTiers).not.toContain(7)
  expect(s.banked).toBe(Math.floor((100 * 70) / 100))
})

// Checks the Memory Leak's misses cost 4, then 5, then 6 in the game flow, and the run's HP follows.
test('the leak fight charges its rising miss cost', () => {
  let s = send(beforeLeak('flow-leak-miss', { hp: 40 }), { type: 'enterRoom', roomId: 'f3-boss' }, { type: 'typedStart', nowMs: 0 })
  const fail = failFor(PYTHON_CHALLENGES['leak-1'])
  s = send(s, { type: 'typedResult', result: fail, nowMs: 1000 }, { type: 'typedResult', result: fail, nowMs: 2000 }, { type: 'typedResult', result: fail, nowMs: 3000 })
  expect(s.run!.hp).toBe(40 - 4 - 5 - 6)
  expect(s.typed!.misses).toBe(3)
})

// Checks every floor 3 typed room charges a miss: its elite and the Memory Leak each lower the run's HP by the fight's missCost, the guard the balance player's floor 3 misses lean on.
test('floor 3 typed misses cost HP', () => {
  const floor3 = onFloor3('flow-floor3-miss', { hp: 40 })
  const typedIds = floor3.floor!.rooms.filter((r) => r.kind === 'elite' || r.kind === 'boss').map((r) => r.id)
  expect(typedIds).toContain('f3-boss')
  expect(typedIds.length).toBeGreaterThan(1)
  for (const roomId of typedIds) {
    const rooms = floor3.floor!.rooms.map((r) => (r.id === 'f3-start' ? { ...r, next: [roomId] } : r))
    let s = send({ ...floor3, floor: { ...floor3.floor!, rooms }, roomId: 'f3-start', visited: ['f3-start'] }, { type: 'enterRoom', roomId }, { type: 'typedStart', nowMs: 0 })
    expect(s.screen).toBe('typed')
    const cost = missCost(s.typed!)
    expect(cost).toBeGreaterThan(0)
    s = send(s, { type: 'typedResult', result: failFor(PYTHON_CHALLENGES[s.typed!.challengeIds[0]]), nowMs: 1000 })
    expect(s.run!.hp).toBe(40 - cost)
  }
})

// Checks floor 3 fights the plan's bugs as they are: floor 2's Imp and Rats at floor 2 strength, and the Ogre and the Heisenbug unchanged.
test('floor 3 rooms fight their plan, every bug as it is', () => {
  for (const [bugId, tough] of [['indentationImp', false], ['raceConditionRats', false], ['stackOverflowOgre', false], ['heisenbug', false]] as [BugId, boolean][]) {
    let s = onFloor3('flow-tough-3')
    const rooms = s.floor!.rooms.map(({ tough: _was, ...r }) => (r.id === 'f3-start' ? { ...r, bugId, ...(tough ? { tough } : {}) } : { ...r, ...(_was ? { tough: _was } : {}) }))
    s = send({ ...s, floor: { ...s.floor!, rooms } }, { type: 'enterRoom', roomId: 'f3-start' })
    const def = tough ? toughen(BUGS[bugId]) : BUGS[bugId]
    expect(s.fight!.bug.maxHp).toBe(def.hp)
    expect(bugForFight(s)).toEqual(def)
  }
})

// Checks floor 3 rewards draw from the floor 3 pool.
test('floor3RewardsUseFloor3Pool', () => {
  let s = send(onFloor3('flow-pool-3'), { type: 'enterRoom', roomId: 'f3-start' })
  s = { ...s, fight: { ...s.fight!, bug: { ...s.fight!.bug, hp: 1 } } }
  s = send(playCardFight(s), { type: 'continue' })
  expect(s.screen).toBe('reward')
  expect(s.offers).toEqual(rewardOffers(createRng('flow-pool-3').fork('room:f3-start'), 'f3-start', 3))
})

// Checks the Hydra's three heads prove tiers 4, 5 and 6, which the run carries down to floor 3 and the run end adds to the save beside floor 1's.
test('hydraProvesTiers4To6', () => {
  let s = passTypedRoom(send(beforeHydra('flow-hydra-tiers'), { type: 'enterRoom', roomId: 'f2-boss' }))
  expect(s.report!.bugId).toBe('spaghettiHydra')
  expect(s.report!.provedTiers).toEqual([4, 5, 6])
  s = send(s, { type: 'continue' })
  expect(s.run!.provedTiers).toEqual([2, 3, 4, 5, 6])
  s = send(s, { type: 'descend' })
  const parent = s.floor!.rooms.find((r) => r.next.includes('f3-boss'))!
  s = send({ ...s, roomId: parent.id, visited: ['f3-start', parent.id] }, { type: 'enterRoom', roomId: 'f3-boss' }, { type: 'passRoom' })
  expect(s.save.provedTiers).toEqual([2, 3, 4, 5, 6])
})

// Checks a floor 2 fight against a floor 1 bug uses its tougher copy, and one against a floor 2 bug uses it as it is.
test('toughRoomsUseToughen', () => {
  for (const [bugId, tough] of [['nullPointerBeetle', true], ['infiniteLoopMoth', true], ['indentationImp', false]] as [BugId, boolean][]) {
    let s = onFloor2('flow-tough')
    const rooms = s.floor!.rooms.map(({ tough: _was, ...r }) => (r.id === 'f2-start' ? { ...r, bugId, ...(tough ? { tough } : {}) } : { ...r, ...(_was ? { tough: _was } : {}) }))
    s = { ...s, floor: { ...s.floor!, rooms } }
    s = send(s, { type: 'enterRoom', roomId: 'f2-start' })
    const def = tough ? toughen(BUGS[bugId]) : BUGS[bugId]
    expect(s.fight!.bug.maxHp).toBe(def.hp)
    expect(s.fight!.bug.intents).toEqual(def.intents)
    expect(bugForFight(s)).toEqual(def)
  }
  const beetle = toughen(BUGS.nullPointerBeetle)
  expect(beetle.hp).toBe(30)
  expect(beetle.intents[0]).toEqual({ kind: 'attack', amount: 8 })
  const one = send(initialGame(freshSave(), false), { type: 'startRun', seed: 'flow-tough', difficulty: 'student' }, { type: 'enterRoom', roomId: 'start' })
  expect(bugForFight(one)).toEqual(BUGS[one.floor!.rooms[0].bugId as BugId])
  expect(bugForFight(initialGame(freshSave(), false))).toBeNull()
})

// Checks floor 2 rewards and its shop draw from the floor 2 pool, while floor 1 rewards stay as they were.
test('floor2RewardsUseFloor2Pool', () => {
  let s = send(onFloor2('flow-pool'), { type: 'enterRoom', roomId: 'f2-start' })
  s = { ...s, fight: { ...s.fight!, bug: { ...s.fight!.bug, hp: 1 } } }
  s = send(playCardFight(s), { type: 'continue' })
  expect(s.screen).toBe('reward')
  expect(s.offers).toEqual(rewardOffers(createRng('flow-pool').fork('room:f2-start'), 'f2-start', 2))

  const shopId = s.floor!.rooms.find((r) => r.kind === 'shop')!.id
  const shop = send(inFrontOf({ ...s, screen: 'map', offers: [] }, shopId), { type: 'enterRoom', roomId: shopId })
  expect(shop.screen).toBe('shop')
  expect(shop.offers).toEqual(rewardOffers(createRng('flow-pool').fork(`room:${shopId}`), shopId, 2))

  let one = send(initialGame(freshSave(), false), { type: 'startRun', seed: 'flow-pool', difficulty: 'student' }, { type: 'enterRoom', roomId: 'start' })
  one = { ...one, fight: { ...one.fight!, bug: { ...one.fight!.bug, hp: 1 } } }
  one = send(playCardFight(one), { type: 'continue' })
  expect(one.offers).toEqual(rewardOffers(createRng('flow-pool').fork('room:start'), 'start'))
})

// Checks a whole shuffled run plays through all three floors with the greedy player and passing typed rounds, walking down twice, and ends won at the Memory Leak.
test('a seeded greedy run plays through three floors to the Memory Leak', () => {
  // Seed picked so this simple player finishes three floors; balance across seeds is checked in tests/unit/balance.test.ts.
  let s = send(initialGame(freshSave(), false), { type: 'startRun', seed: 'flow-three-floors', difficulty: 'beginner' })
  let walks = 0
  for (let guard = 0; guard < 400 && s.screen !== 'runEnd'; guard++) {
    if (s.screen === 'map') s = send(s, { type: 'enterRoom', roomId: reachable(s)[0] })
    else if (s.screen === 'fight') s = playCardFight(s)
    else if (s.screen === 'typed') s = passTypedRoom(s)
    else if (s.screen === 'report') s = send(s, { type: 'continue' })
    else if (s.screen === 'reward') s = send(s, { type: 'chooseReward', pick: { card: s.offers[0].uid } })
    else if (s.screen === 'rest') s = send(s, { type: 'rest' })
    else if (s.screen === 'shop') s = send(s, { type: 'continue' })
    else if (s.screen === 'betweenFloors') {
      walks++
      s = send(s, { type: 'descend' })
    } else throw new Error(`Unexpected screen ${s.screen}`)
  }
  expect(walks).toBe(2)
  expect(s.screen).toBe('runEnd')
  expect(s.outcome).toBe('won')
  expect(s.run!.floor).toBe(3)
  expect(s.run!.floorsCleared).toBe(3)
  expect(s.visited.at(-1)).toBe('f3-boss')
  expect(s.visited.every((id) => id.startsWith('f3-'))).toBe(true)
})

// Checks a startRun with perks starts the run with them, and one with no perks (as every log before The Repo has) starts plain.
test('startRun applies the perks it carries, and none when it carries none', () => {
  const perked = send(initialGame(freshSave(), false), { type: 'startRun', seed: 'perk-run', difficulty: 'beginner', perks: ['extraRam', 'warmCache'] })
  expect(perked.run).toMatchObject({ hp: 45, maxHp: 45, bounty: 15, startBounty: 15, perks: ['extraRam', 'warmCache'] })
  const plain = send(initialGame(freshSave(), false), { type: 'startRun', seed: 'perk-run', difficulty: 'beginner' })
  expect(plain.run).toMatchObject({ hp: 40, maxHp: 40, bounty: 0, startBounty: 0, perks: [] })
  expect(perked.floor).toEqual(plain.floor)
})

// Checks the first day is the same for everyone: a save that owns every perk still starts the tutorial plain.
test('perksNeverApplyToTheTutorial', () => {
  const save = { ...freshSave(), perks: ['extraRam', 'warmCache', 'cleanBuild', 'linter'] as SaveData['perks'] }
  const s = send(initialGame(save, false), { type: 'startTutorial' })
  expect(s.run).toMatchObject({ hp: 40, maxHp: 40, bounty: 0, startBounty: 0, perks: [] })
  expect(s.run!.deck.some((c) => c.upgraded)).toBe(false)
})

// Checks a Warm cache run that ends without earning anything banks nothing, and one that earns banks only what it earned.
test('a Warm cache run banks only what the run earned', () => {
  const start = send(initialGame(freshSave(), false), { type: 'startRun', seed: 'warm-bank', difficulty: 'beginner', perks: ['warmCache'] })
  const atBoss = { ...start, roomId: 'r3a', visited: ['start', 'r1a', 'r2a', 'r3a'], run: { ...start.run!, hp: 5 } }
  let s = send(atBoss, { type: 'enterRoom', roomId: 'boss' }, { type: 'typedStart', nowMs: 0 })
  s = send(s, { type: 'typedResult', result: failFor(PYTHON_CHALLENGES['bomb-1']), nowMs: 1000 }, { type: 'continue' })
  expect(s.screen).toBe('runEnd')
  expect(s.banked).toBe(0)
  expect(s.save.bankedBounty).toBe(0)
  let e = send({ ...atBoss, run: { ...atBoss.run!, bounty: 35 } }, { type: 'enterRoom', roomId: 'boss' }, { type: 'typedStart', nowMs: 0 })
  e = send(e, { type: 'typedResult', result: failFor(PYTHON_CHALLENGES['bomb-1']), nowMs: 1000 }, { type: 'continue' })
  expect(e.banked).toBe(10)
})

// Checks buying a perk on the title spends banked Bug Bounty and records the perk, and is never stopped by a finished run.
test('buyPerk on the title or after a run spends the bank and records the perk', () => {
  const title = initialGame({ ...freshSave(), bankedBounty: 100 }, false)
  const bought = send(title, { type: 'buyPerk', perk: 'extraRam' })
  expect(bought.save.bankedBounty).toBe(40)
  expect(bought.save.perks).toEqual(['extraRam'])
  expect(bought.screen).toBe('title')
  expect(title.save.bankedBounty).toBe(100)
  let ended = send(beforeBoss('perk-end', { hp: 5 }), { type: 'enterRoom', roomId: 'boss' }, { type: 'typedStart', nowMs: 0 })
  ended = send(ended, { type: 'typedResult', result: failFor(PYTHON_CHALLENGES['bomb-1']), nowMs: 1000 }, { type: 'continue' })
  expect(ended.screen).toBe('runEnd')
  const afterEnd = send({ ...ended, save: { ...ended.save, bankedBounty: 60 } }, { type: 'buyPerk', perk: 'extraRam' })
  expect(afterEnd.save).toMatchObject({ bankedBounty: 0, perks: ['extraRam'] })
})

// Checks every refusal: too little banked adds the note, an owned perk changes nothing, and a run on the go refuses with its note and spends nothing.
test('buyPerk refusals in the game flow', () => {
  const short = send(initialGame({ ...freshSave(), bankedBounty: 79 }, false), { type: 'buyPerk', perk: 'linter' })
  expect(short.notes).toEqual(['notEnoughBounty'])
  expect(short.save.bankedBounty).toBe(79)
  const owned = initialGame({ ...freshSave(), bankedBounty: 500, perks: ['linter'] }, false)
  expect(send(owned, { type: 'buyPerk', perk: 'linter' })).toBe(owned)
  const onMap = send(initialGame({ ...freshSave(), bankedBounty: 500 }, false), { type: 'startRun', seed: 'perk-map', difficulty: 'beginner' })
  const refused = send(onMap, { type: 'buyPerk', perk: 'extraRam' })
  expect(refused.notes).toEqual(['perksAfterRun'])
  expect(refused.save).toBe(onMap.save)
  expect(refused.run).toBe(onMap.run)
  const bogus = initialGame({ ...freshSave(), bankedBounty: 500 }, false)
  expect(send(bogus, { type: 'buyPerk', perk: 'bogus' as SaveData['perks'][number] })).toBe(bogus)
})

// Checks The Repo opens from the title and goes back to it, with a tier only when a real one is asked for (1 to 7, so a floor 3 report opens at tier 7).
test('openRepo from the title and closeRepo back', () => {
  const title = initialGame(freshSave(), false)
  const repo = send(title, { type: 'openRepo' })
  expect(repo.screen).toBe('repo')
  expect(repo.repo).toEqual({ tier: null, from: 'title' })
  expect(send(title, { type: 'openRepo', tier: 4 }).repo).toEqual({ tier: 4, from: 'title' })
  expect(send(title, { type: 'openRepo', tier: 7 }).repo).toEqual({ tier: 7, from: 'title' })
  for (const tier of [0, 8, 2.5, Number.NaN]) expect(send(title, { type: 'openRepo', tier }).repo?.tier).toBeNull()
  const back = send(repo, { type: 'closeRepo' })
  expect(back.screen).toBe('title')
  expect(back.repo).toBeNull()
  expect(send(title, { type: 'closeRepo' })).toBe(title)
})

// Checks a report's concept link opens The Repo mid-run with the run kept, buying is refused there, and Back returns to the same report.
test('openRepo from a report keeps the run and closeRepo returns to it', () => {
  const start = send(initialGame({ ...freshSave(), bankedBounty: 500 }, false), { type: 'startRun', seed: 'repo-report', difficulty: 'student' })
  const onReport = playCardFight(send(start, { type: 'enterRoom', roomId: 'start' }))
  expect(onReport.screen).toBe('report')
  const repo = send(onReport, { type: 'openRepo', tier: 2 })
  expect(repo).toMatchObject({ screen: 'repo', repo: { tier: 2, from: 'report' } })
  expect(repo.run).toBe(onReport.run)
  expect(repo.report).toBe(onReport.report)
  const refused = send(repo, { type: 'buyPerk', perk: 'extraRam' })
  expect(refused.notes).toEqual(['perksAfterRun'])
  expect(refused.save).toBe(repo.save)
  const back = send(refused, { type: 'closeRepo' })
  expect({ ...back, notes: onReport.notes }).toEqual(onReport)
})

// Checks The Repo from the run end leaves the finished run behind, keeps what it banked, and Back goes to the title.
test('openRepo from the run end leaves the finished run behind', () => {
  let ended = send(beforeBoss('repo-end', { hp: 5, bounty: 40 }), { type: 'enterRoom', roomId: 'boss' }, { type: 'typedStart', nowMs: 0 })
  ended = send(ended, { type: 'typedResult', result: failFor(PYTHON_CHALLENGES['bomb-1']), nowMs: 1000 }, { type: 'continue' })
  expect(ended.screen).toBe('runEnd')
  const repo = send(ended, { type: 'openRepo' })
  expect(repo).toMatchObject({ screen: 'repo', run: null, floor: null, repo: { tier: null, from: 'title' } })
  expect(repo.save).toBe(ended.save)
  const bought = send({ ...repo, save: { ...repo.save, bankedBounty: 50 } }, { type: 'buyPerk', perk: 'warmCache' })
  expect(bought.save).toMatchObject({ bankedBounty: 0, perks: ['warmCache'] })
  expect(send(repo, { type: 'closeRepo' }).screen).toBe('title')
})

// Checks The Repo can't be opened from a screen in the middle of a room, where leaving would lose the moment.
test('openRepo does nothing on the map, in a fight or a typed round', () => {
  const onMap = send(initialGame(freshSave(), false), { type: 'startRun', seed: 'repo-map', difficulty: 'student' })
  expect(send(onMap, { type: 'openRepo' })).toBe(onMap)
  const inFight = send(onMap, { type: 'enterRoom', roomId: 'start' })
  expect(send(inFight, { type: 'openRepo', tier: 1 })).toBe(inFight)
  const typed = send(beforeBoss('repo-typed'), { type: 'enterRoom', roomId: 'boss' })
  expect(typed.screen).toBe('typed')
  expect(send(typed, { type: 'openRepo' })).toBe(typed)
})

// Stands a seeded floor 1 run in front of one of its elite typed rooms, with the start room leading straight to it.
function beforeElite(seed: string, run?: Partial<NonNullable<GameState['run']>>): { state: GameState; eliteId: string } {
  const s = send(initialGame(freshSave(), false), { type: 'startRun', seed, difficulty: 'beginner' })
  const eliteId = s.floor!.rooms.find((r) => r.kind === 'elite')!.id
  const rooms = s.floor!.rooms.map((r) => (r.id === 'start' ? { ...r, next: [eliteId] } : r))
  return { state: { ...s, floor: { ...s.floor!, rooms }, roomId: 'start', visited: ['start'], run: { ...s.run!, ...run } }, eliteId }
}

// Checks passing a typed room clears it for moving on with no Bug Bounty, no bonuses, no proof, no card offers and no HP lost, after a miss too.
test('passGivesNoBountyNoProofNoHpLoss', () => {
  const { state, eliteId } = beforeElite('flow-pass', { bounty: 12 })
  expect(state.run!.passedTyped).toBe(false)
  let s = send(state, { type: 'enterRoom', roomId: eliteId }, { type: 'typedStart', nowMs: 0 })
  const challenge = PYTHON_CHALLENGES[s.typed!.challengeIds[0]]
  s = send(s, { type: 'typedResult', result: failFor(challenge), nowMs: 1000 })
  const hpAfterMiss = s.run!.hp
  expect(hpAfterMiss).toBeLessThan(state.run!.hp)
  const passed = send(s, { type: 'passRoom' })
  expect(passed.screen).toBe('map')
  expect(passed.run).toMatchObject({ bounty: 12, hp: hpAfterMiss, provedTiers: [], passedTyped: true, floorsCleared: 0 })
  expect(passed.report).toBeNull()
  expect(passed.offers).toEqual([])
  expect(passed.typed).toBeNull()
  expect(passed.visited).toEqual(['start', eliteId])
  expect(reachable(passed)).toEqual(state.floor!.rooms.find((r) => r.id === eliteId)!.next)
})

// Checks passRoom is refused anywhere but a typed room: the title, the map, a card fight and a report all stay as they were.
test('passRoom does nothing off the typed screen', () => {
  const title = initialGame(freshSave(), false)
  expect(send(title, { type: 'passRoom' })).toBe(title)
  const onMap = send(title, { type: 'startRun', seed: 'flow-pass-off', difficulty: 'student' })
  expect(send(onMap, { type: 'passRoom' })).toBe(onMap)
  const inFight = send(onMap, { type: 'enterRoom', roomId: 'start' })
  expect(send(inFight, { type: 'passRoom' })).toBe(inFight)
  const report = playCardFight(inFight)
  expect(report.screen).toBe('report')
  expect(send(report, { type: 'passRoom' })).toBe(report)
})

// Checks a passed floor 1 boss still opens the between floors screen but is not a floor cleared, and a passed Hydra ends the run won with its three heads passed at once, banking with no floor share and no proof.
test('passedBossMovesOnButIsNotAFloorCleared', () => {
  let s = send(beforeBoss('flow-pass-boss', { bounty: 30 }), { type: 'enterRoom', roomId: 'boss' }, { type: 'passRoom' })
  expect(s.screen).toBe('betweenFloors')
  expect(s.bossPassed).toBe(true)
  expect(s.run).toMatchObject({ floor: 1, floorsCleared: 0, bounty: 30, provedTiers: [], passedTyped: true })
  expect(s.report).toBeNull()
  s = send(s, { type: 'descend' })
  expect(s.screen).toBe('map')
  expect(s.bossPassed).toBe(false)
  expect(s.run!.floor).toBe(2)
  const parent = s.floor!.rooms.find((r) => r.next.includes('f2-boss'))!
  s = send({ ...s, roomId: parent.id, visited: ['f2-start', parent.id] }, { type: 'enterRoom', roomId: 'f2-boss' })
  expect(s.typed!.challengeIds).toEqual(['hydra-1', 'hydra-2', 'hydra-3'])
  expect(s.typed!.index).toBe(0)
  const bankBefore = s.save.bankedBounty
  s = send(s, { type: 'passRoom' })
  expect(s.screen).toBe('betweenFloors')
  expect(s.bossPassed).toBe(true)
  expect(s.run).toMatchObject({ floor: 2, floorsCleared: 0, bounty: 30, provedTiers: [] })
  expect(s.save.bankedBounty).toBe(bankBefore)
  s = send(s, { type: 'descend' })
  expect(s.run!.floor).toBe(3)
  const leakParent = s.floor!.rooms.find((r) => r.next.includes('f3-boss'))!
  s = send({ ...s, roomId: leakParent.id, visited: ['f3-start', leakParent.id] }, { type: 'enterRoom', roomId: 'f3-boss' }, { type: 'passRoom' })
  expect(s.screen).toBe('runEnd')
  expect(s.outcome).toBe('won')
  expect(s.run).toMatchObject({ floorsCleared: 0, bounty: 30, provedTiers: [] })
  expect(s.banked).toBe(15)
  expect(s.save.bankedBounty).toBe(bankBefore + 15)
  expect(s.save.provedTiers).toEqual([])
})

// Checks a passed Hydra after a beaten Logic Bomb keeps floor 1's count and its proof: the walk down says the Hydra was passed, only the floors whose bosses were beaten are counted, and the Hydra's tiers stay unproved.
test('a passed Hydra after a beaten Logic Bomb counts one floor', () => {
  let s = onFloor2('flow-pass-hydra')
  expect(s.run!.floorsCleared).toBe(1)
  const provedOnFloor1 = s.run!.provedTiers
  expect(provedOnFloor1.length).toBeGreaterThan(0)
  const parent = s.floor!.rooms.find((r) => r.next.includes('f2-boss'))!
  s = send({ ...s, roomId: parent.id, visited: ['f2-start', parent.id] }, { type: 'enterRoom', roomId: 'f2-boss' }, { type: 'passRoom' })
  expect(s.screen).toBe('betweenFloors')
  expect(s.bossPassed).toBe(true)
  expect(s.run!.floorsCleared).toBe(1)
  expect(s.run!.provedTiers).toEqual(provedOnFloor1)
  s = send(s, { type: 'descend' })
  const leakParent = s.floor!.rooms.find((r) => r.next.includes('f3-boss'))!
  s = passTypedRoom(send({ ...s, roomId: leakParent.id, visited: ['f3-start', leakParent.id] }, { type: 'enterRoom', roomId: 'f3-boss' }))
  s = send(s, { type: 'continue' })
  expect(s.screen).toBe('runEnd')
  expect(s.run!.floorsCleared).toBe(2)
  expect(s.save.provedTiers).toEqual([...provedOnFloor1, 7])
})

// Checks a tutorial with its typed rooms passed still finishes the first day won, banks its card fights, and proves no concepts.
test('passedTutorialProvesNothing', () => {
  let s = send(initialGame(freshSave(), false), { type: 'startTutorial' })
  for (let guard = 0; guard < 50 && s.screen !== 'runEnd'; guard++) {
    if (s.screen === 'map') s = send(s, { type: 'enterRoom', roomId: reachable(s)[0] })
    else if (s.screen === 'fight') s = playCardFight(s)
    else if (s.screen === 'typed') s = send(s, { type: 'passRoom' })
    else if (s.screen === 'report') s = send(s, { type: 'continue' })
    else if (s.screen === 'reward') s = send(s, { type: 'chooseReward', pick: { card: s.offers[0].uid } })
    else if (s.screen === 'rest') s = send(s, { type: 'rest' })
    else throw new Error(`Unexpected screen ${s.screen}`)
  }
  expect(s.screen).toBe('runEnd')
  expect(s.outcome).toBe('won')
  expect(s.visited).toEqual(['tut-moth', 'tut-t1', 'tut-beetle', 'tut-t2', 'tut-t3', 'tut-rest', 'boss'])
  expect(s.run).toMatchObject({ passedTyped: true, provedTiers: [], floorsCleared: 0 })
  expect(s.save.provedTiers).toEqual([])
  expect(s.run!.bounty).toBe(20)
  expect(s.banked).toBe(10)
  expect(s.save.bankedBounty).toBe(10)
})

// Checks the browser test's simple moves (break, three prints and squash each turn, the first card on offer, rest) beat the first day's moth and beetle with every typed room passed, so the tutorial e2e with Python hidden can finish the day.
test('the e2e moves finish a first day with its typed rooms passed', () => {
  let s = send(initialGame(freshSave(), false), { type: 'startTutorial' })
  for (let guard = 0; guard < 80 && s.screen !== 'runEnd'; guard++) {
    if (s.screen === 'map') s = send(s, { type: 'enterRoom', roomId: reachable(s)[0] })
    else if (s.screen === 'typed') s = send(s, { type: 'passRoom' })
    else if (s.screen === 'reward') s = send(s, { type: 'chooseReward', pick: { card: s.offers[0].uid } })
    else if (s.screen === 'rest') s = send(s, { type: 'rest' })
    else if (s.screen === 'report') s = send(s, { type: 'continue' })
    else if (s.screen === 'fight') {
      for (let turn = 1; turn <= 12 && s.screen === 'fight'; turn++) {
        for (const code of ['break', 'print', 'print', 'print', 'squash']) {
          const card = s.fight!.hand.find((c) => c.cost <= s.fight!.player.compute && cardFace(c).code.startsWith(code))
          if (card) s = send(s, { type: 'playCard', uid: card.uid })
        }
        s = send(s, { type: 'endTurn' })
      }
      expect(s.screen).toBe('report')
    } else throw new Error(`Unexpected screen ${s.screen}`)
  }
  expect(s).toMatchObject({ screen: 'runEnd', outcome: 'won', banked: 10 })
  expect(s.save.provedTiers).toEqual([])
})

// Checks the reducer imports the words-free rules table and never the full challenges, so the challenge words stay out of the first screen.
test('the reducer reads only CHALLENGE_RULES', () => {
  const source = readFileSync(new URL('../../src/game/flow.ts', import.meta.url), 'utf8')
  expect(source).toMatch(/import \{ CHALLENGE_RULES \} from '\.\.\/challenges\/rules\.ts'/)
  expect(source).not.toMatch(/^import (?!type\b).*challenges\/python/m)
})

// Checks the reducer and the run rules never import the Rubber Duck's words or fingerprints, so askDuck only counts ducks and the Duck's words load with the typed screen.
test('the reducer never imports the Duck', () => {
  for (const path of ['../../src/game/flow.ts', '../../src/core/typedFight.ts', '../../src/core/rewards.ts', '../../src/core/run.ts', '../../src/game/runLog.ts']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8')
    expect(source, path).not.toMatch(/runner\/duck|fingerprints\.json/)
  }
})

// Builds a result shaped like a round that never reached the tests: a timeout or a blocked import.
function stoppedResult(status: 'timeout' | 'blocked'): RoundResult {
  return { status, tests: [], behavior: [], stdout: '', ...(status === 'blocked' ? { error: { name: 'ImportError', line: 1, message: 'blocked', plain: 'blocked' } } : {}) }
}

// Builds a result shaped like a round that stopped on a Python error in its first test.
function errorFor(challenge: Challenge): RoundResult {
  const fail = failFor(challenge)
  return { ...fail, status: 'error', tests: [{ ...fail.tests[0], got: 'NameError' }], error: { name: 'NameError', line: 2, message: "name 'q' is not defined", plain: 'free' } }
}

// Checks the tutorial starts with one free duck and a shuffled run with none.
test('tutorialGivesOneDuck', () => {
  const tutorial = send(initialGame(freshSave(), false), { type: 'startTutorial' })
  expect(tutorial.run!.ducks).toBe(1)
  const shuffled = send(initialGame(freshSave(), false), { type: 'startRun', seed: 'duck-run', difficulty: 'student' })
  expect(shuffled.run!.ducks).toBe(0)
})

// Checks askDuck spends one duck once per failed run (asking again about the same run is free), a new result lets it be asked again, and the no-hints bonus still pays.
test('askDuckSpendsOneOnceAndKeepsNoHintsBonus', () => {
  const { state, eliteId } = beforeElite('flow-duck', { ducks: 2 })
  let s = send(state, { type: 'enterRoom', roomId: eliteId }, { type: 'typedStart', nowMs: 0 })
  expect(s.typed!.duckAsked).toBe(false)
  expect(send(s, { type: 'askDuck' })).toBe(s)
  const challenge = PYTHON_CHALLENGES[s.typed!.challengeIds[0]]
  s = send(s, { type: 'typedResult', result: failFor(challenge), nowMs: 1000 })
  s = send(s, { type: 'askDuck' })
  expect(s.run!.ducks).toBe(1)
  expect(s.typed!.duckAsked).toBe(true)
  expect(send(s, { type: 'askDuck' })).toBe(s)
  s = send(s, { type: 'typedResult', result: errorFor(challenge), nowMs: 2000 })
  expect(s.typed!.duckAsked).toBe(false)
  s = send(s, { type: 'askDuck' })
  expect(s.run!.ducks).toBe(0)
  s = send(s, { type: 'typedResult', result: failFor(challenge), nowMs: 3000 })
  expect(send(s, { type: 'askDuck' })).toBe(s)
  expect(s.typed!.cleanSoFar.noHints).toBe(true)
  for (let step = 4; s.screen === 'typed'; step++) {
    const id = s.typed!.challengeIds[s.typed!.index]
    s = send(s, { type: 'typedResult', result: passFor(PYTHON_CHALLENGES[id]), nowMs: step * 1000 })
  }
  expect(s.screen).toBe('report')
  expect(s.report!.bonuses).toContain('noHints')
})

// Checks askDuck does nothing after a timeout, a blocked import or a pass, or anywhere but the typed screen.
test('askDuckRefusedWithoutAFailedRun', () => {
  const { state, eliteId } = beforeElite('flow-duck-no', { ducks: 3 })
  expect(send(state, { type: 'askDuck' })).toBe(state)
  const s = send(state, { type: 'enterRoom', roomId: eliteId }, { type: 'typedStart', nowMs: 0 })
  const challenge = PYTHON_CHALLENGES[s.typed!.challengeIds[0]]
  for (const result of [stoppedResult('timeout'), stoppedResult('blocked')]) {
    const after = send(s, { type: 'typedResult', result, nowMs: 1000 })
    expect(after.screen).toBe('typed')
    expect(send(after, { type: 'askDuck' })).toBe(after)
  }
  if (s.typed!.challengeIds.length > 1) {
    const passed = send(s, { type: 'typedResult', result: passFor(challenge), nowMs: 1000 })
    expect(passed.screen).toBe('typed')
    expect(send(passed, { type: 'askDuck' })).toBe(passed)
  }
  const failed = send({ ...s, run: { ...s.run!, ducks: 0 } }, { type: 'typedResult', result: failFor(challenge), nowMs: 1000 })
  expect(send(failed, { type: 'askDuck' })).toBe(failed)
})

// Checks the shop sells a duck for 15, refuses a fourth without a note, and notes a short Bug Bounty.
test('the shop sells ducks up to three', () => {
  let s = beforeBoss('flow-duck-shop', { bounty: 50, ducks: 2 })
  s = { ...s, screen: 'map', roomId: 'start', visited: ['start'] }
  const shopId = s.floor!.rooms.find((r) => r.kind === 'shop')!.id
  s = { ...s, floor: { ...s.floor!, rooms: s.floor!.rooms.map((r) => (r.id === 'start' ? { ...r, next: [shopId] } : r)) } }
  s = send(s, { type: 'enterRoom', roomId: shopId })
  const offers = s.offers
  s = send(s, { type: 'shop', buy: { duck: true } })
  expect(s.run).toMatchObject({ ducks: 3, bounty: 35 })
  expect(s.offers).toEqual(offers)
  expect(send(s, { type: 'shop', buy: { duck: true } })).toBe(s)
  const short = send({ ...s, run: { ...s.run!, ducks: 1, bounty: 14 } }, { type: 'shop', buy: { duck: true } })
  expect(short.notes).toEqual(['notEnoughBounty'])
  expect(short.run).toMatchObject({ ducks: 1, bounty: 14 })
})

// Checks ducks are never banked or saved: a run that ends with three banks the same as one with none, and the save gains no duck field.
test('ducksDoNotBank', () => {
  const end = (ducks: number) => {
    const s = beforeBoss('flow-duck-bank', { bounty: 40, ducks })
    return send({ ...s, run: { ...s.run!, hp: 1 } }, { type: 'enterRoom', roomId: 'boss' }, { type: 'typedResult', result: failFor(PYTHON_CHALLENGES['bomb-1']), nowMs: 1000 }, { type: 'continue' })
  }
  const none = end(0)
  const three = end(3)
  expect(three.screen).toBe('runEnd')
  expect(three.banked).toBe(none.banked)
  expect(three.save).toEqual(none.save)
  expect(JSON.stringify(three.save)).not.toMatch(/duck/i)
})

// Checks askDuck keeps the code it carries for the note, an ask with no code still spends a duck and keeps none, and the next result clears it.
test('askDuckKeepsItsCode', () => {
  const { state, eliteId } = beforeElite('flow-duck-code', { ducks: 2 })
  let s = send(state, { type: 'enterRoom', roomId: eliteId }, { type: 'typedStart', nowMs: 0 })
  const challenge = PYTHON_CHALLENGES[s.typed!.challengeIds[0]]
  s = send(s, { type: 'typedResult', result: failFor(challenge), nowMs: 1000 }, { type: 'askDuck', code: 'x = 1' })
  expect(s.run!.ducks).toBe(1)
  expect(s.typed!.duckCode).toBe('x = 1')
  s = send(s, { type: 'typedResult', result: failFor(challenge), nowMs: 2000 })
  expect(s.typed!.duckCode).toBeUndefined()
  s = send(s, { type: 'askDuck' })
  expect(s.run!.ducks).toBe(0)
  expect(s.typed!.duckAsked).toBe(true)
  expect(s.typed!.duckCode).toBeUndefined()
})

// Checks walkthroughSeen adds a tier to the save once and keeps the list sorted, mid-run without touching the run, and that the list outlives the run's end.
test('walkthroughSeen adds once, sorted', () => {
  const title = initialGame(freshSave(), false)
  const one = send(title, { type: 'walkthroughSeen', tier: 5 })
  expect(one.save.walkthroughsSeen).toEqual([5])
  expect(one.screen).toBe('title')
  const two = send(one, { type: 'walkthroughSeen', tier: 2 }, { type: 'walkthroughSeen', tier: 7 })
  expect(two.save.walkthroughsSeen).toEqual([2, 5, 7])
  expect(send(two, { type: 'walkthroughSeen', tier: 5 })).toBe(two)
  expect(title.save.walkthroughsSeen).toEqual([])
  const run = send(title, { type: 'startRun', seed: 'flow-walkthrough', difficulty: 'beginner', rules: RULES_VERSION })
  const seen = send(run, { type: 'walkthroughSeen', tier: 4 })
  expect(seen.save.walkthroughsSeen).toEqual([4])
  expect(seen.run).toBe(run.run)
  expect(seen.screen).toBe(run.screen)
  expect(send(seen, { type: 'toTitle' }).save.walkthroughsSeen).toEqual([4])
})

// Checks a tier outside 1 to 7, or one that is not a whole number, changes nothing.
test('walkthroughSeen ignores a tier outside 1 to 7', () => {
  const title = initialGame(freshSave(), false)
  for (const tier of [0, 8, -1, 2.5, Number.NaN]) {
    expect(send(title, { type: 'walkthroughSeen', tier })).toBe(title)
  }
})

// Checks the tiers the run in hand has proved, as its end will bank them: the run's own list mid-run, the first day's tiers once its boss's report (or The Repo opened from it) is on screen, and nothing once the run is over.
test('tiersProvedThisRun counts what the run end will bank', () => {
  const day = send(initialGame(freshSave(), false), { type: 'startTutorial' })
  const inBossRoom: GameState = { ...day, roomId: day.floor!.bossId, run: { ...day.run!, provedTiers: [2] } }
  expect(tiersProvedThisRun({ ...inBossRoom, screen: 'typed' })).toEqual([2])
  const bossReport: GameState = { ...inBossRoom, screen: 'report', report: { bugId: 'logicBomb', bounty: 30, provedTiers: [2, 3], bonuses: [] } }
  expect(tiersProvedThisRun(bossReport)).toEqual([1, 2, 3])
  expect(tiersProvedThisRun(send(bossReport, { type: 'openRepo', tier: 2 }))).toEqual([1, 2, 3])
  expect(tiersProvedThisRun({ ...bossReport, run: { ...bossReport.run!, passedTyped: true } })).toEqual([2, 3])
  expect(tiersProvedThisRun({ ...bossReport, screen: 'runEnd' })).toEqual([])
  expect(tiersProvedThisRun(initialGame(freshSave(), false))).toEqual([])
})
