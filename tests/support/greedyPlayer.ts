/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.1
 * Intent: A simple scripted card player shared by the balance tests and the game flow tests, so both drive fights the same way, plus a whole two-floor run played by it for the run balance tests.
 * Decision: It plays break first against a looping bug, the guard first after a null pointer, then the strongest cards it can afford, and gives a header its best print as the body; it is a test stand-in for a sensible player, not game AI. A whole run walks the first room ahead, rests, takes the first card offered and walks past the shop, and answers every typed round with the challenge's stored reference, which the runner tests prove passes in real Python, so here a reference answer is a passing result on the first try; that keeps the run balance about the card fights and HP the run carries, not about typing.
 */
import type { Challenge } from '../../src/challenges/types.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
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
  if (card.id === 'for') return 50
  if (card.id === 'tryExcept') return 20
  if (card.id === 'print') return 30 + (card.damage ?? 0)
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
    if (pick.id === 'for' || pick.id === 'tryExcept' || pick.id === 'if') {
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
  /** Beat the Hydra, so the run ended won. */
  clearedFloor2: boolean
  outcome: 'won' | 'lost' | 'stuck'
  /** HP left when the run ended. */
  hp: number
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

// Answers every challenge in the current typed room with its reference, one second apart.
function answerByReferences(state: GameState): GameState {
  let s = send(state, { type: 'typedStart', nowMs: 0 })
  for (let step = 1; s.screen === 'typed'; step++) {
    const id = s.typed!.challengeIds[s.typed!.index]
    s = send(s, { type: 'typedResult', result: referenceResult(PYTHON_CHALLENGES[id]), nowMs: step * 1000 })
  }
  return s
}

// Plays one whole seeded run with the greedy player from the title to its end, and says how far it got.
export function greedyRun(seed: string, difficulty: Difficulty): GreedyRunResult {
  const save: SaveData = structuredClone({ ...DEFAULT_SAVE, provedTiers: [...DEFAULT_SAVE.provedTiers], settings: { ...DEFAULT_SAVE.settings } })
  let s = send(initialGame(save, false), { type: 'startRun', seed, difficulty })
  let clearedFloor1 = false
  let reachedHydra = false
  for (let step = 0; step < RUN_STEP_LIMIT && s.screen !== 'runEnd'; step++) {
    const before = s
    if (s.screen === 'map') {
      const next = reachable(s)[0]
      if (next === 'f2-boss') reachedHydra = true
      s = send(s, { type: 'enterRoom', roomId: next })
    } else if (s.screen === 'fight') s = playRunFight(s)
    else if (s.screen === 'typed') s = answerByReferences(s)
    else if (s.screen === 'report') s = send(s, { type: 'continue' })
    else if (s.screen === 'reward') s = send(s, { type: 'chooseReward', pick: { card: s.offers[0].uid } })
    else if (s.screen === 'rest') s = send(s, { type: 'rest' })
    else if (s.screen === 'shop') s = send(s, { type: 'continue' })
    else if (s.screen === 'betweenFloors') {
      clearedFloor1 = true
      s = send(s, { type: 'descend' })
    }
    if (s === before) break
  }
  const outcome = s.screen === 'runEnd' && s.outcome !== null ? s.outcome : 'stuck'
  return { clearedFloor1, reachedHydra, clearedFloor2: outcome === 'won' && s.run!.floor === 2, outcome, hp: s.run?.hp ?? 0 }
}
