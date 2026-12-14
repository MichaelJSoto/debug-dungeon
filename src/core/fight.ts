/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: The card fight rules: start a fight, play and take back cards, and end a turn by running the program and then the bug's intent.
 * Decision: Every function clones its input state and returns the copy, so the screens can keep old states for undo and replays, and all randomness comes from the passed-in seeded Rng.
 */
import type { BugDef, Intent } from './bugs.ts'
import { DEFAULT_CONDITION, isHeader } from './cards.ts'
import type { Card, Condition } from './cards.ts'
import type { Rng } from './rng.ts'

/** Cards drawn at the start of every turn. */
const HAND_SIZE = 5
/** Compute the player gets back at the start of every turn. */
const COMPUTE_PER_TURN = 3
/** Why a header that ends the program does nothing. */
const FIZZLE_REASON = 'Nothing came after this card, so it had nothing to run.'

/** One thing that happened in a fight, kept in order in the fight log. */
export type FightEvent =
  | { kind: 'damage'; target: 'bug' | 'player'; amount: number }
  | { kind: 'heal'; target: 'bug'; amount: number }
  | { kind: 'blocked' }
  | { kind: 'fizzle'; cardUid: string; reason: string }
  | { kind: 'loopBroken' }
  | { kind: 'squashed' }
  | { kind: 'nameError' }

/** Everything about a fight in progress; a plain object so it can be cloned and saved. */
export interface FightState {
  bug: { id: string; hp: number; maxHp: number; laps: number; looping: boolean; intentIndex: number; intents: Intent[] }
  player: { hp: number; maxHp: number; shield: number; compute: number; vars: { x: number | null } }
  draw: Card[]
  hand: Card[]
  discard: Card[]
  program: Card[]
  turn: number
  status: 'playing' | 'won' | 'lost'
  log: FightEvent[]
}

// Sets up a fight: the deck shuffled into the draw pile, a hand of 5, full Compute, and the bug at full HP.
export function startFight(bug: BugDef, deck: readonly Card[], player: { hp: number; maxHp: number }, rng: Rng): FightState {
  const state: FightState = {
    bug: { id: bug.id, hp: bug.hp, maxHp: bug.hp, laps: 0, looping: false, intentIndex: 0, intents: structuredClone(bug.intents) },
    player: { hp: player.hp, maxHp: player.maxHp, shield: 0, compute: COMPUTE_PER_TURN, vars: { x: null } },
    draw: rng.shuffle(structuredClone(deck)),
    hand: [],
    discard: [],
    program: [],
    turn: 1,
    status: 'playing',
    log: [],
  }
  drawCards(state, HAND_SIZE, rng)
  return state
}

// Moves a card from the hand to the end of the program and spends its Compute, or says why it cannot.
export function playCard(
  state: FightState,
  cardUid: string,
): { ok: true; state: FightState } | { ok: false; reason: 'not_in_hand' | 'not_enough_compute' | 'fight_over' } {
  if (state.status !== 'playing') return { ok: false, reason: 'fight_over' }
  const index = state.hand.findIndex((c) => c.uid === cardUid)
  if (index === -1) return { ok: false, reason: 'not_in_hand' }
  if (state.hand[index].cost > state.player.compute) return { ok: false, reason: 'not_enough_compute' }
  const s = structuredClone(state)
  const [card] = s.hand.splice(index, 1)
  s.program.push(card)
  s.player.compute -= card.cost
  return { ok: true, state: s }
}

// Moves the last program card back to the hand and refunds its Compute; any other card leaves the state as it is.
export function takeBack(state: FightState, cardUid: string): FightState {
  const last = state.program[state.program.length - 1]
  if (state.status !== 'playing' || last?.uid !== cardUid) return state
  const s = structuredClone(state)
  const card = s.program.pop()!
  s.hand.push(card)
  s.player.compute += card.cost
  return s
}

// Ends the turn: runs the program, then (if the bug still stands) its intent, then discards, draws 5 and refills Compute.
export function endTurn(state: FightState, rng: Rng): FightState {
  if (state.status !== 'playing') return state
  const s = structuredClone(state)
  runProgram(s)
  if (s.status === 'playing') bugTurn(s)
  s.discard.push(...s.program)
  s.program = []
  if (s.status !== 'playing') return s
  s.discard.push(...s.hand)
  s.hand = []
  drawCards(s, HAND_SIZE, rng)
  s.player.compute = COMPUTE_PER_TURN
  s.turn += 1
  return s
}

// Draws up to n cards from the front of the draw pile, shuffling the discard in when the pile runs out.
function drawCards(s: FightState, n: number, rng: Rng): void {
  for (let i = 0; i < n; i++) {
    if (s.draw.length === 0) {
      if (s.discard.length === 0) return
      s.draw = rng.shuffle(s.discard)
      s.discard = []
    }
    s.hand.push(s.draw.shift()!)
  }
}

// Runs the program cards in order, each header taking the next card as its body, and stops the moment the bug falls.
function runProgram(s: FightState): void {
  for (let i = 0; i < s.program.length && s.status === 'playing'; i = afterBody(s.program, i)) runCard(s, i)
}

// Returns the index just past the card at i and, for a header, past its whole body.
function afterBody(program: readonly Card[], i: number): number {
  return isHeader(program[i]) && i + 1 < program.length ? afterBody(program, i + 1) : i + 1
}

// Runs the card at index i of the program, including its body when it is a header.
function runCard(s: FightState, i: number): void {
  const card = s.program[i]
  if (isHeader(card) && i + 1 >= s.program.length) {
    s.log.push({ kind: 'fizzle', cardUid: card.uid, reason: FIZZLE_REASON })
    return
  }
  switch (card.id) {
    case 'print':
      return runPrint(s, i)
    case 'assign':
      s.player.vars.x = card.value ?? 0
      return
    case 'squash':
      if (s.bug.hp < 10) {
        s.bug.hp = 0
        s.log.push({ kind: 'squashed' })
        s.status = 'won'
      } else hitBug(s, 1)
      return
    case 'break':
      s.bug.looping = false
      s.log.push({ kind: 'loopBroken' })
      return
    case 'if':
      if (conditionHolds(s, card.condition ?? DEFAULT_CONDITION)) runCard(s, i + 1)
      return
    case 'for':
      for (let r = 0; r < (card.repeat ?? 0) && s.status === 'playing'; r++) runCard(s, i + 1)
      return
    case 'tryExcept':
      s.player.shield += card.blocks ?? 0
      runCard(s, i + 1)
      return
  }
}

// Runs a print: after an earlier assign card it deals x (or raises a NameError if x is gone), otherwise its own damage.
function runPrint(s: FightState, i: number): void {
  const printsX = s.program.slice(0, i).some((c) => c.id === 'assign')
  if (!printsX) return hitBug(s, s.program[i].damage ?? 0)
  if (s.player.vars.x === null) s.log.push({ kind: 'nameError' })
  else hitBug(s, s.player.vars.x)
}

// Says whether an if card's condition is true right now; a missing x never passes a comparison.
function conditionHolds(s: FightState, c: Condition): boolean {
  const subject = c.subject === 'bug.hp' ? s.bug.hp : c.subject === 'moth.laps' ? s.bug.laps : s.player.vars.x
  if (c.op === 'is not None') return subject !== null
  if (subject === null) return false
  return c.op === '<' ? subject < (c.value ?? 0) : subject > (c.value ?? 0)
}

// Deals damage to the bug, flooring its HP at 0 and winning the fight when it gets there.
function hitBug(s: FightState, amount: number): void {
  if (amount <= 0) return
  s.bug.hp = Math.max(0, s.bug.hp - amount)
  s.log.push({ kind: 'damage', target: 'bug', amount })
  if (s.bug.hp === 0) s.status = 'won'
}

// Carries out the bug's current intent, then moves on to its next one; only attacks act for now.
function bugTurn(s: FightState): void {
  const intents = s.bug.intents
  if (intents.length === 0) return
  const intent = intents[s.bug.intentIndex % intents.length]
  s.bug.intentIndex = (s.bug.intentIndex + 1) % intents.length
  if (intent.kind === 'attack') hitPlayer(s, intent.amount)
}

// Lands one attack on the player: a point of shield cancels it whole, otherwise HP drops (floored at 0) and 0 loses.
function hitPlayer(s: FightState, amount: number): void {
  if (s.player.shield > 0) {
    s.player.shield -= 1
    s.log.push({ kind: 'blocked' })
    return
  }
  s.player.hp = Math.max(0, s.player.hp - amount)
  s.log.push({ kind: 'damage', target: 'player', amount })
  if (s.player.hp === 0) s.status = 'lost'
}
