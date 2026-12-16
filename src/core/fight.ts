/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: The card fight rules: start a fight, play and take back cards, and end a turn by running the program and then the bug's intent and its effects, including the Indentation Imp's shove and the Race Condition Rats' two moves.
 * Decision: Every function clones its input state and returns the copy, so the screens can keep old states for undo and replays, and all randomness comes from the passed-in seeded Rng. The log also marks each card as it starts to run (ran) and the start of the bug's turn (bugTurn), so the fight screen can replay a turn step by step and light up the line that is running; these are new event kinds, so nothing that reads the older events changes. A shove lands on the first header of the next program: the header runs its own part with an empty body (a try still shields) and its body then runs once at the top level, carrying its own body if it is a header too (spec call 12). The rats' order is drawn from the turn's rng only on a race turn, so fights against every other bug draw exactly what they did before. Compute per turn is exported so the fight screen can show "Compute 2 of 3" from the same number.
 */
import { currentIntent } from './bugs.ts'
import type { BugDef, Intent } from './bugs.ts'
import { DEFAULT_CONDITION, isHeader } from './cards.ts'
import type { Card, Condition } from './cards.ts'
import type { Rng } from './rng.ts'

/** Cards drawn at the start of every turn. */
const HAND_SIZE = 5
/** Compute the player gets back at the start of every turn. */
export const COMPUTE_PER_TURN = 3
/** Why a header that ends the program does nothing. */
const FIZZLE_REASON = 'Nothing came after this card, so it had nothing to run.'
/** Why the first card fizzles after the Null Pointer Beetle's nullPoint. */
const NULL_POINT_REASON = "The Null Pointer Beetle's null pointer made this card do nothing. Next time it aims one, start your program with if x is not None to guard against it."
/** Why a card jumbled by the Syntax Slug's slime does nothing. */
const JUMBLED_REASON = 'Slime jumbled this card, so Python could not read it. It clears at the end of this turn.'
/** Why a shoved if or for does nothing: its body was pushed out of it. */
const SHOVE_REASON = "The Indentation Imp shoved this block's indent away, so nothing was inside it. The card under it ran once, on its own."
/** HP a looping bug heals at the start of every lap. */
const LOOP_HEAL = 2

/** One thing that happened in a fight, kept in order in the fight log. */
export type FightEvent =
  | { kind: 'damage'; target: 'bug' | 'player'; amount: number }
  | { kind: 'heal'; target: 'bug'; amount: number }
  | { kind: 'blocked' }
  | { kind: 'fizzle'; cardUid: string; reason: string }
  | { kind: 'loopBroken' }
  | { kind: 'squashed' }
  | { kind: 'nameError' }
  | { kind: 'ran'; cardUid: string }
  | { kind: 'bugTurn' }
  | { kind: 'gnaw'; removed: number }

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
  /** Lasting bug effects: nullPoint arms a fizzle for the next program's first card; jumbled holds the uids of slimed cards in hand; shove empties the next program's first block. */
  effects: { nullPoint: boolean; jumbled: string[]; shove: boolean }
}

// Sets up a fight: the deck shuffled into the draw pile, a hand of 5, full Compute, and the bug at full HP.
export function startFight(bug: BugDef, deck: readonly Card[], player: { hp: number; maxHp: number }, rng: Rng): FightState {
  const state: FightState = {
    bug: { id: bug.id, hp: bug.hp, maxHp: bug.hp, laps: 0, looping: bug.looping ?? false, intentIndex: 0, intents: structuredClone(bug.intents) },
    player: { hp: player.hp, maxHp: player.maxHp, shield: 0, compute: COMPUTE_PER_TURN, vars: { x: null } },
    draw: rng.shuffle(structuredClone(deck)),
    hand: [],
    discard: [],
    program: [],
    turn: 1,
    status: 'playing',
    log: [],
    effects: { nullPoint: false, jumbled: [], shove: false },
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

// Ends the turn: runs the program, then (if the bug still stands) its turn, clears jumbles, discards, draws 5, refills Compute, and lands any slime on the new hand.
export function endTurn(state: FightState, rng: Rng): FightState {
  if (state.status !== 'playing') return state
  const s = structuredClone(state)
  runProgram(s)
  const intent = s.status === 'playing' ? bugTurn(s, rng) : undefined
  s.effects.jumbled = []
  s.discard.push(...s.program)
  s.program = []
  if (s.status !== 'playing') return s
  s.discard.push(...s.hand)
  s.hand = []
  drawCards(s, HAND_SIZE, rng)
  s.player.compute = COMPUTE_PER_TURN
  s.turn += 1
  if (intent?.kind === 'slime' && s.hand.length > 0) s.effects.jumbled = [rng.pick(s.hand).uid]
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

// Runs the program cards in order, each header taking the next card as its body, and stops the moment the bug falls; an armed nullPoint fizzles the first block unless it is an if x is not None, and an armed shove empties the first header that has a body; both clear after this program.
function runProgram(s: FightState): void {
  let start = 0
  if (s.effects.nullPoint) {
    s.effects.nullPoint = false
    const first = s.program[0]
    if (first && !guardsNone(first)) {
      s.log.push({ kind: 'fizzle', cardUid: first.uid, reason: NULL_POINT_REASON })
      start = afterBody(s.program, 0)
    }
  }
  const shoved = s.effects.shove ? s.program.findIndex((c, i) => i >= start && isHeader(c) && i + 1 < s.program.length) : -1
  s.effects.shove = false
  for (let i = start; i < s.program.length && s.status === 'playing'; ) {
    if (i === shoved) {
      runShovedHeader(s, i)
      i += 1
    } else {
      runCard(s, i)
      i = afterBody(s.program, i)
    }
  }
}

// Runs a shoved header with an empty body: a try still adds its shield, while an if or a for has nothing inside and fizzles.
function runShovedHeader(s: FightState, i: number): void {
  const card = s.program[i]
  s.log.push({ kind: 'ran', cardUid: card.uid })
  if (s.effects.jumbled.includes(card.uid)) {
    s.log.push({ kind: 'fizzle', cardUid: card.uid, reason: JUMBLED_REASON })
    return
  }
  if (card.id === 'tryExcept') s.player.shield += card.blocks ?? 0
  else s.log.push({ kind: 'fizzle', cardUid: card.uid, reason: SHOVE_REASON })
}

// Says whether a card is an if x is not None, the one first card that a nullPoint lets run.
function guardsNone(card: Card): boolean {
  return card.id === 'if' && card.condition?.subject === 'x' && card.condition.op === 'is not None'
}

// Returns the index just past the card at i and, for a header, past its whole body.
function afterBody(program: readonly Card[], i: number): number {
  return isHeader(program[i]) && i + 1 < program.length ? afterBody(program, i + 1) : i + 1
}

// Runs the card at index i of the program, including its body when it is a header.
function runCard(s: FightState, i: number): void {
  const card = s.program[i]
  s.log.push({ kind: 'ran', cardUid: card.uid })
  if (s.effects.jumbled.includes(card.uid)) {
    s.log.push({ kind: 'fizzle', cardUid: card.uid, reason: JUMBLED_REASON })
    return
  }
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

// Runs the bug's turn: a new lap (with a heal while looping), then its current intent, then moves on to its next one; returns the intent it used.
function bugTurn(s: FightState, rng: Rng): Intent | undefined {
  s.log.push({ kind: 'bugTurn' })
  s.bug.laps += 1
  if (s.bug.looping) healBug(s, LOOP_HEAL)
  if (s.bug.intents.length === 0) return undefined
  const intent = currentIntent(s)
  s.bug.intentIndex = (s.bug.intentIndex + 1) % s.bug.intents.length
  switch (intent.kind) {
    case 'attack':
      hitPlayer(s, intent.amount)
      break
    case 'nullPoint':
      s.effects.nullPoint = true
      break
    case 'rename':
      s.player.vars.x = null
      break
    case 'shove':
      s.effects.shove = true
      break
    case 'race':
      race(s, intent.amount, rng)
      break
    case 'slime':
    case 'loopHeal':
      // Slime lands after the new hand is drawn, in endTurn; loopHeal is the looping heal above, so it adds nothing here.
      break
  }
  return intent
}

// Runs the rats' two moves in an order drawn from the turn's rng: an attack and a gnaw that takes all shield, stopping if the attack ends the fight.
function race(s: FightState, amount: number, rng: Rng): void {
  const gnawFirst = rng.next() < 0.5
  if (gnawFirst) gnaw(s)
  hitPlayer(s, amount)
  if (!gnawFirst && s.status === 'playing') gnaw(s)
}

// Takes away all of the player's shield and logs how much went.
function gnaw(s: FightState): void {
  s.log.push({ kind: 'gnaw', removed: s.player.shield })
  s.player.shield = 0
}

// Heals the bug by up to amount, capped at its max HP, and logs what it actually healed.
function healBug(s: FightState, amount: number): void {
  const healed = Math.min(amount, s.bug.maxHp - s.bug.hp)
  if (healed <= 0) return
  s.bug.hp += healed
  s.log.push({ kind: 'heal', target: 'bug', amount: healed })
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
