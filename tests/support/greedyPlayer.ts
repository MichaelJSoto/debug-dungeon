/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.4
 * Intent: A simple scripted card player shared by the balance tests and the game flow tests, so both drive fights the same way, plus a whole three-floor run played by it for the run balance tests.
 * Decision: It plays break first against a looping bug, the guard first after a null pointer, then the strongest cards it can afford, and gives a header its best print as the body; it is a test stand-in for a sensible player, not game AI. A whole run walks the first room ahead, rests, takes the first card offered and walks past the shop, and answers every typed round with the challenge's stored reference, which the runner tests prove passes in real Python, so here a reference answer is a passing result on the first try; that keeps the run balance about the card fights and HP the run carries, not about typing. Version 1.2 (stage 5, Task 12): a run is three floors long. Floors 1 and 2 are played exactly as before (first room ahead, first card offered), so their numbers stay comparable with stage 4's. On floor 3 the player picks each next room from a fork of the floor's seed, takes the offered card it plays best (or skips offers it would never play, rather than thin its deck), and sends one failing run on each typed challenge before its reference, so the elites and the Memory Leak's rising miss cost show in the numbers. It plays the floor 3 cards too: fall and the hand comprehension for damage, with open only while plates are on it, and no print or for while a Vanish is armed, since those would miss. Version 1.3 (stage 6, Task 10): the player picks each next room from a fork of the floor's seed on every floor, not just floor 3 (the same fork names: floor:N, then route: and the room it stands in), so floors 1 and 2 no longer always take the first room ahead and the balance numbers come from runs that take different routes. Its other habits stay as they were. A run's result lists every room it picked (the floor, its place among the rooms ahead and how many there were), so a test can see the routes vary. Version 1.4 (stage 6, Task 11): a typed miss that takes the last HP now holds the round until Continue, so the run player presses Continue there and the run ends as before.
 */
import type { Challenge } from '../../src/challenges/types.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { createRng } from '../../src/core/rng.ts'
import { fallDamage } from '../../src/core/cards.ts'
import type { Card } from '../../src/core/cards.ts'
import { playCard } from '../../src/core/fight.ts'
import type { FightState } from '../../src/core/fight.ts'
import type { Difficulty } from '../../src/core/run.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'
import { gameReducer, initialGame, reachable } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import type { GameAction } from '../../src/game/actions.ts'
import type { RoundResult } from '../../src/runner/types.ts'

// Scores a card for the greedy player: higher plays first, and zero or less never plays.
export function greedyScore(card: Card, s: FightState): number {
  if (s.effects.jumbled.includes(card.uid)) return -100
  if (card.id === 'break') return s.bug.looping ? 100 : -100
  if (card.id === 'if' && card.condition?.op === 'is not None') return s.effects.nullPoint ? 90 : -50
  if (card.id === 'squash') return s.bug.hp < 10 ? 80 : 1
  if (card.id === 'withOpen') return s.player.plates > 0 ? 70 : -10
  if (card.id === 'for') return s.effects.vanish ? -10 : 50
  if (card.id === 'fall') return 40 + fallDamage(card.value ?? 0)
  if (card.id === 'sumHand') return 30 + (card.damage ?? 0) * (s.hand.length - 1)
  if (card.id === 'tryExcept') return 20
  if (card.id === 'print') return s.effects.vanish ? -10 : 30 + (card.damage ?? 0)
  return -10
}

// Returns the uids the greedy player would play this turn, in order, without ending the turn.
export function greedyPlays(state: FightState): string[] {
  const plays: string[] = []
  let s = state
  // Plays one card by uid and remembers it, or says it could not.
  const play = (uid: string): boolean => {
    const result = playCard(s, uid)
    if (!result.ok) return false
    s = result.state
    plays.push(uid)
    return true
  }
  for (;;) {
    const pick = s.hand
      .filter((c) => c.cost <= s.player.compute && greedyScore(c, s) > 0)
      .sort((a, b) => greedyScore(b, s) - greedyScore(a, s))[0]
    if (!pick || !play(pick.uid)) return plays
    if (pick.id === 'for' || pick.id === 'tryExcept' || pick.id === 'if' || pick.id === 'withOpen') {
      const body = s.hand
        .filter((c) => c.cost <= s.player.compute && c.id === 'print')
        .sort((a, b) => (b.damage ?? 0) - (a.damage ?? 0))[0]
      if (body) play(body.uid)
    }
  }
}

// Plays the greedy player's whole turn of cards and returns the state before End turn.
export function greedyTurn(state: FightState): FightState {
  let s = state
  for (const uid of greedyPlays(state)) {
    const result = playCard(s, uid)
    if (result.ok) s = result.state
  }
  return s
}

/** Turns a card fight may last before the run player counts it as stuck and stops. */
const RUN_TURN_LIMIT = 40

/** Steps a whole run may take before the run player stops, so a broken flow can never hang a test. */
const RUN_STEP_LIMIT = 400

/** How far one greedy run got. */
export interface GreedyRunResult {
  /** Beat the Logic Bomb, so the run went down to floor 2. */
  clearedFloor1: boolean
  /** Entered the Spaghetti Code Hydra's room. */
  reachedHydra: boolean
  /** Beat the Hydra, so the run went down to floor 3. */
  clearedFloor2: boolean
  /** Entered the Memory Leak's room. */
  reachedLeak: boolean
  /** Beat the Memory Leak, so the run ended won. */
  clearedFloor3: boolean
  outcome: 'won' | 'lost' | 'stuck'
  /** HP left when the run ended. */
  hp: number
  /** Every room it picked on the map, in order: the floor, the place of its pick among the rooms ahead (0 is the first), and how many there were. */
  choices: RouteChoice[]
}

/** One room picked on the map: which floor, which of the rooms ahead (0 is the first) and how many were ahead. */
export interface RouteChoice {
  floor: number
  index: number
  of: number
}

// Builds the result the challenge's stored reference earns: every value test and behavior check passed.
export function referenceResult(challenge: Challenge): RoundResult {
  return {
    status: 'passed',
    tests: challenge.valueTests.map((_, i) => ({ label: `test ${i + 1}`, passed: true, expected: 'ok', got: 'ok' })),
    behavior: challenge.behaviorChecks.map((c) => ({ kind: c.kind, passed: true })),
    stdout: '',
  }
}

// Builds one miss on a challenge: its first value test fails and everything else passes, so the miss costs one hit under either damage rule.
export function missResult(challenge: Challenge): RoundResult {
  const passed = referenceResult(challenge)
  const tests = passed.tests.map((t, i) => (i === 0 ? { ...t, passed: false, got: 'wrong' } : t))
  return { ...passed, status: 'failed', tests }
}

// Sends actions one after another and returns the last state.
function send(state: GameState, ...actions: GameAction[]): GameState {
  return actions.reduce(gameReducer, state)
}

// Plays the current card fight with the greedy player until it ends or runs past the turn limit.
function playRunFight(state: GameState): GameState {
  let s = state
  for (let turn = 0; turn < RUN_TURN_LIMIT && s.screen === 'fight'; turn++) {
    s = send(s, ...greedyPlays(s.fight!).map((uid): GameAction => ({ type: 'playCard', uid })), { type: 'endTurn' })
  }
  return s
}

// Answers every challenge in the current typed room with its reference, one second apart, first sending one miss on each when missFirst is set.
function answerByReferences(state: GameState, missFirst: boolean): GameState {
  let s = send(state, { type: 'typedStart', nowMs: 0 })
  for (let step = 1; s.screen === 'typed' && s.typed!.status === 'playing'; step++) {
    const id = s.typed!.challengeIds[s.typed!.index]
    const miss = missFirst && s.typed!.attempts === 0
    s = send(s, { type: 'typedResult', result: miss ? missResult(PYTHON_CHALLENGES[id]) : referenceResult(PYTHON_CHALLENGES[id]), nowMs: step * 1000 })
  }
  return s
}

/** How much the run player wants each card as a floor 3 reward; a card left out is one it never plays, so it skips the offer rather than thin its deck. */
const REWARD_WANT: Partial<Record<Card['id'], number>> = { fall: 5, sumHand: 4, withOpen: 3, for: 2, print: 1 }

// Picks the floor 3 reward the run player wants most, or skip when it would never play any of the offers.
function pickReward(offers: readonly Card[]): GameAction {
  const best = [...offers].sort((a, b) => (REWARD_WANT[b.id] ?? 0) - (REWARD_WANT[a.id] ?? 0))[0]
  return { type: 'chooseReward', pick: best && (REWARD_WANT[best.id] ?? 0) > 0 ? { card: best.uid } : 'skip' }
}

// Picks the room the run player enters next on any floor: one drawn from a fork of the floor's seed by the room it stands in, so the balance numbers come from runs that take different routes.
function pickRoom(state: GameState): string {
  const ahead = reachable(state)
  if (ahead.length === 1) return ahead[0]
  const rng = createRng(state.run!.seed).fork(`floor:${state.run!.floor}`).fork(`route:${state.roomId ?? 'start'}`)
  return ahead[rng.int(0, ahead.length - 1)]
}

// Plays one whole seeded run with the greedy player from the title to its end, and says how far it got. On every floor it picks its route by the floor's seed; on floors 1 and 2 it takes the first card offered and solves each typed challenge first time, and on floor 3 it takes the reward it plays best and misses each typed challenge once before solving it.
export function greedyRun(seed: string, difficulty: Difficulty): GreedyRunResult {
  const save: SaveData = structuredClone({ ...DEFAULT_SAVE, provedTiers: [...DEFAULT_SAVE.provedTiers], settings: { ...DEFAULT_SAVE.settings } })
  let s = send(initialGame(save, false), { type: 'startRun', seed, difficulty })
  const result = { clearedFloor1: false, reachedHydra: false, clearedFloor2: false, reachedLeak: false }
  const choices: RouteChoice[] = []
  for (let step = 0; step < RUN_STEP_LIMIT && s.screen !== 'runEnd'; step++) {
    const before = s
    const floor = s.run?.floor ?? 1
    if (s.screen === 'map') {
      const next = pickRoom(s)
      const ahead = reachable(s)
      choices.push({ floor, index: ahead.indexOf(next), of: ahead.length })
      if (next === 'f2-boss') result.reachedHydra = true
      if (next === 'f3-boss') result.reachedLeak = true
      s = send(s, { type: 'enterRoom', roomId: next })
    } else if (s.screen === 'fight') s = playRunFight(s)
    else if (s.screen === 'typed') s = s.typed!.status === 'lost' ? send(s, { type: 'continue' }) : answerByReferences(s, floor === 3)
    else if (s.screen === 'report') s = send(s, { type: 'continue' })
    else if (s.screen === 'reward') s = send(s, floor === 3 ? pickReward(s.offers) : { type: 'chooseReward', pick: { card: s.offers[0].uid } })
    else if (s.screen === 'rest') s = send(s, { type: 'rest' })
    else if (s.screen === 'shop') s = send(s, { type: 'continue' })
    else if (s.screen === 'betweenFloors') {
      if (floor === 1) result.clearedFloor1 = true
      if (floor === 2) result.clearedFloor2 = true
      s = send(s, { type: 'descend' })
    }
    if (s === before) break
  }
  const outcome = s.screen === 'runEnd' && s.outcome !== null ? s.outcome : 'stuck'
  return { ...result, clearedFloor3: outcome === 'won' && s.run!.floor === 3, outcome, hp: s.run?.hp ?? 0, choices }
}
