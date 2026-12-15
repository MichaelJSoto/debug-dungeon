/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Checks the game flow from the title to the end of a run: entering rooms, card fights, typed rounds, reports, rewards, the shop, rest, banking and settings.
 * Decision: The flow is one pure reducer, so whole runs are played here in Node with scripted actions: card fights by the shared greedy player, typed rounds by hand-built passing or failing results.
 */
import { expect, test } from 'vitest'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'
import type { Challenge } from '../../src/challenges/types.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import { SHOP_PRICES } from '../../src/core/rewards.ts'
import { TUTORIAL_SEED, fightAfterTurn, gameReducer, initialGame, reachable } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import type { GameAction } from '../../src/game/actions.ts'
import { greedyPlays } from '../support/greedyPlayer.ts'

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

// Checks beating the boss's three rounds pays boss Bug Bounty, proves tiers 2 and 3, then ends the run won.
test('the boss win ends the run won with floorsCleared 1', () => {
  let s = send(beforeBoss(), { type: 'enterRoom', roomId: 'boss' })
  expect(s.screen).toBe('typed')
  expect(s.typed!.speaker).toBe('logicBomb')
  s = passTypedRoom(s)
  expect(s.screen).toBe('report')
  expect(s.report).toEqual({ bugId: 'logicBomb', bounty: 45, provedTiers: [2, 3], bonuses: ['noHints', 'firstTry', 'fast'] })
  s = send(s, { type: 'continue' })
  expect(s.screen).toBe('runEnd')
  expect(s.outcome).toBe('won')
  expect(s.run!.floorsCleared).toBe(1)
  expect(s.banked).toBe(27)
  expect(s.save.bankedBounty).toBe(27)
  expect(s.save.provedTiers).toEqual([2, 3])
})

// Checks a fatal wrong answer ends the run lost and banks half of the Bug Bounty on Beginner.
test('losing at 0 HP ends the run lost and banks 50% on Beginner', () => {
  let s = send(beforeBoss('flow-lose', { hp: 5, bounty: 21 }), { type: 'enterRoom', roomId: 'boss' }, { type: 'typedStart', nowMs: 0 })
  s = send(s, { type: 'typedResult', result: failFor(PYTHON_CHALLENGES['bomb-1']), nowMs: 1000 })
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
  let s = passTypedRoom(send(beforeBoss('flow-twice', { bounty: 10 }), { type: 'enterRoom', roomId: 'boss' }))
  s = send(s, { type: 'continue' })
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
