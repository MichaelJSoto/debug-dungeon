/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.11
 * Intent: The card fight rules: start a fight, play and take back cards, and end a turn by running the program and then the bug's intent and its effects, including the Indentation Imp's shove, the Race Condition Rats' two moves, the floor 2 cards for h in hits, def strike() and raise KeyboardInterrupt, and floor 3's Stack Overflow Ogre (plates and Topple) and Heisenbug (Vanish) and its three cards (with open, fall and the hand comprehension).
 * Decision: Every function clones its input state and returns the copy, so the screens can keep old states for undo and replays, and all randomness comes from the passed-in seeded Rng. The log also marks each card as it starts to run (ran) and the start of the bug's turn (bugTurn), so the fight screen can replay a turn step by step and light up the line that is running; these are new event kinds, so nothing that reads the older events changes. A shove lands on the first header of the next program: the header runs its own part with an empty body (a try still shields) and its body then runs once at the top level, carrying its own body if it is a header too (spec call 12). The rats' order is drawn from the turn's rng only on a race turn, so fights against every other bug draw exactly what they did before. Compute per turn is exported so the fight screen can show "Compute 2 of 3" from the same number. hits is one list for the whole fight that gains an item each turn, so for h in hits grows the longer a fight goes. def strike() saves a copy of its whole body (a header keeps its own body) with uids marked strike:, so a saved card never shares a uid with a card in hand and the screen lights the strike() line while it runs; an emptied def saves an empty strike() (spec call 12), and so does a def played last with nothing after it, since the panel writes it as def strike(): pass. Code inside strike() keeps Python's local scope, as The Repo's tier 5 card teaches: an x = there makes a local x that is gone when strike() returns, so the fight's x never changes and the card says why, and a def strike() there makes a local strike() that changes nothing. Python decides this from the whole body, so when the saved body assigns x (an x = under a nested def belongs to that def), every read of x in it is the local one, and a read before the assign (an if x over x = 5) is Python's UnboundLocalError, logged as the same NameError the fight already shows. A def's body is one card or one chain of headers ending in one card, so an x = is always its last card and every read of a local x comes before it: the engine only needs to know whether x is local, never a local value, and a body that assigns x holds no print. A print saved after an x = in its program was written as print(x), so it keeps that mark (readsX) and reads x at the moment strike() runs on a later turn, the way Python reads a global when the body assigns no x of its own: whatever x holds then, or a NameError if x has gone missing. Nothing local outlives the call, so rules stay pure and a fight still replays from its actions. strike() runs before the program and is no card of it, so a null pointer and a shove still find the first played card and header. raise acts like Python (spec call 11): it stops the rest of the program, logs each later card as unreached, and skips the bug's next turn unless that bug skipped its last one; try does not catch it, just as except Exception does not catch KeyboardInterrupt. Python refuses a break outside a loop, so a break run by strike() with no loop of its own around it does nothing, and the program panel writes it as a pass with a note. Version 1.7 (stage 5): plates are a number on the player that Stack adds one to (logged as plate with the new count) and Topple turns into one hit of 4 a plate, logged as topple with the total before the hit lands, so a try block catches the whole Topple as it catches any attack (replaced in 1.8, where each plate is its own hit through the shield rule); the pile falls either way, since the plates came down whether or not they hit. A Topple with no plates does nothing to the player and uses no shield, and still logs topple 0 so the turn's story says it came to nothing. Vanish works the way nullPoint does: the bug's turn arms it and the next program uses it up, so it is cleared once that program has run, however it ended. While it is armed every print that would deal damage logs missed, with its reason, and deals nothing, a print saved in strike() included, because strike() runs as part of the program. A print(x) with x gone stays a NameError, since Python stops at the missing name before anything prints, and every card that changes the bug's HP without printing still lands. Version 1.8 (stage 5, Task 6): a Topple now lands as one hit of 4 a plate, each through the shield rule, so one shield point blocks one plate rather than the whole Topple; the pile still clears before the first hit, the log says topple with the plates and the damage each, then one damage or blocked per plate, and the hits stop once the player falls. with open is a header whose cleanup runs after its body whatever the body did: a NameError, a fizzle, a raise that stops the program (Python runs a with block's exit on KeyboardInterrupt too) or a shove that empties it. A with played last is with ...: pass on the panel, so it closes at once instead of fizzling. The cleanup clears every plate, adds the upgrade's shield, and logs closed with what it cleared, so the arena and the live region can say it; inside strike() it runs when strike() does. A with the null pointer or slime stops never opens, so it cleans nothing. fall deals fallDamage of its n and the hand comprehension deals its damage once for each card still in hand when it runs; neither prints, so both land through a Vanish. Version 1.9 (stage 5, Task 7): the hand comprehension run with nothing left in hand logs a fizzle that says why it dealt nothing (the sum of an empty list is 0), so the playback and the live region tell the player instead of the card passing in silence; a hand with cards is unchanged. Version 1.10 (stage 5, Task 11): a read of a local x before strike() sets it still logs the nameError kind, now marked local, so the playback can call it UnboundLocalError the way Python does; nothing that reads the event kind changes. Version 1.11 (stage 5, final fix): the 1.7 words on a try block catching the whole Topple are marked as replaced in 1.8; the rules did not change.
 */
import { currentIntent } from './bugs.ts'
import type { BugDef, Intent } from './bugs.ts'
import { DEFAULT_CONDITION, STRIKE_UID, fallDamage, isHeader } from './cards.ts'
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
/** Why an x = or a def strike() run by strike() changes nothing outside it: Python made a local name, the tier 5 lesson. */
const LOCAL_REASON = 'Names made inside strike() stay inside it, so this changed nothing outside it.'
/** Why a break run by strike() does nothing when strike() has no loop of its own. */
const BREAK_IN_DEF_REASON = 'break only works inside a loop, and strike() has no loop of its own, so this break did nothing.'
/** What a card saved by def strike() has before its uid, so it never matches a card in play. */
const STRIKE_PREFIX = 'strike:'
/** Why a print does nothing while the Heisenbug's Vanish is armed. */
const VANISH_REASON = 'The Heisenbug vanished when you looked at it with print.'
/** Why the hand comprehension dealt nothing when the hand was empty as it ran. */
const EMPTY_HAND_REASON = 'Your hand was empty when this ran. The sum of an empty list is 0, so nothing hit.'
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
  | { kind: 'nameError'; local?: true }
  | { kind: 'ran'; cardUid: string }
  | { kind: 'bugTurn' }
  | { kind: 'gnaw'; removed: number }
  | { kind: 'interrupted' }
  | { kind: 'unreached'; cardUid: string }
  | { kind: 'plate'; plates: number }
  | { kind: 'topple'; plates: number; perPlate: number }
  | { kind: 'missed'; cardUid: string; reason: string }
  | { kind: 'closed'; cardUid: string; plates: number; shield: number }

/** Everything about a fight in progress; a plain object so it can be cloned and saved. */
export interface FightState {
  bug: { id: string; hp: number; maxHp: number; laps: number; looping: boolean; intentIndex: number; intents: Intent[] }
  /** plates is the Stack Overflow Ogre's pile on the player: 0 at the start, one more for each Stack, back to 0 when it topples. */
  player: { hp: number; maxHp: number; shield: number; compute: number; vars: { x: number | null }; plates: number }
  draw: Card[]
  hand: Card[]
  discard: Card[]
  program: Card[]
  turn: number
  /** How many items the hits list has: 1 on the first turn and one more each turn after. */
  hits: number
  status: 'playing' | 'won' | 'lost'
  log: FightEvent[]
  /**
   * Lasting effects: nullPoint arms a fizzle for the next program's first card; jumbled holds the uids of slimed cards in hand; shove empties the next program's first block;
   * strike holds the cards def strike() saved (empty for an emptied def, null before any def), run first in every later program; interrupt is pending from a raise until the bug's
   * turn it skips, then justSkipped until the bug's next turn, so it never skips two in a row. vanish makes every print in the next program miss.
   */
  effects: { nullPoint: boolean; jumbled: string[]; shove: boolean; strike: Card[] | null; interrupt: 'pending' | 'justSkipped' | null; vanish: boolean }
}

// Sets up a fight: the deck shuffled into the draw pile, a hand of 5, full Compute, and the bug at full HP.
export function startFight(bug: BugDef, deck: readonly Card[], player: { hp: number; maxHp: number }, rng: Rng): FightState {
  const state: FightState = {
    bug: { id: bug.id, hp: bug.hp, maxHp: bug.hp, laps: 0, looping: bug.looping ?? false, intentIndex: 0, intents: structuredClone(bug.intents) },
    player: { hp: player.hp, maxHp: player.maxHp, shield: 0, compute: COMPUTE_PER_TURN, vars: { x: null }, plates: 0 },
    draw: rng.shuffle(structuredClone(deck)),
    hand: [],
    discard: [],
    program: [],
    turn: 1,
    hits: 1,
    status: 'playing',
    log: [],
    effects: { nullPoint: false, jumbled: [], shove: false, strike: null, interrupt: null, vanish: false },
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
  s.hits += 1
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

/** Where a list of cards being run came from, and what a break and a raise inside it need to know. */
interface RunContext {
  /** The program itself, or the cards strike() saved. */
  list: 'program' | 'strike'
  /** True inside strike() with no loop between: a break there has nothing to stop. */
  noLoop: boolean
  /** Set once a raise runs: the program index it stopped at, or -1 when it was raised inside strike(). */
  stop: { at: number | null }
  /** True inside a strike() whose own body assigns x, which makes x local there; false everywhere else, where x is the fight's. */
  localX: boolean
}

// Runs strike() if a def saved one, then the program cards in order, each header taking the next card as its body, stopping the moment the bug falls or a raise runs; an armed nullPoint fizzles the first block unless it is an if x is not None, and an armed shove empties the first header that has a body; both clear after this program, every card a raise kept from running is logged as unreached, and an armed vanish clears once the program is over, however it ended (run out, raised or won).
function runProgram(s: FightState): void {
  const stop: RunContext['stop'] = { at: null }
  if (s.effects.strike !== null) runStrike(s, s.effects.strike, stop)
  let start = 0
  if (s.effects.nullPoint) {
    s.effects.nullPoint = false
    const first = s.program[0]
    if (stop.at === null && first && !guardsNone(first)) {
      fizzle(s, first, NULL_POINT_REASON)
      start = afterBody(s.program, 0)
    }
  }
  const shoved = s.effects.shove ? s.program.findIndex((c, i) => i >= start && isHeader(c) && i + 1 < s.program.length) : -1
  s.effects.shove = false
  const ctx: RunContext = { list: 'program', noLoop: false, stop, localX: false }
  for (let i = start; i < s.program.length && s.status === 'playing' && stop.at === null; ) {
    if (i === shoved) {
      runShovedHeader(s, i)
      i += 1
    } else {
      runCard(s, s.program, i, ctx)
      i = afterBody(s.program, i)
    }
  }
  if (stop.at !== null) for (const card of s.program.slice(stop.at + 1)) s.log.push({ kind: 'unreached', cardUid: card.uid })
  s.effects.vanish = false
}

// Runs the saved strike() as the program's first line: one ran event for the line, then its saved cards in order, with x local when its own body assigns x (an assign under a nested def belongs to that def).
function runStrike(s: FightState, saved: readonly Card[], stop: RunContext['stop']): void {
  s.log.push({ kind: 'ran', cardUid: STRIKE_UID })
  const localX = saved.find((c) => c.id === 'assign' || c.id === 'defStrike')?.id === 'assign'
  const ctx: RunContext = { list: 'strike', noLoop: true, stop, localX }
  for (let i = 0; i < saved.length && s.status === 'playing' && stop.at === null; i = afterBody(saved, i)) runCard(s, saved, i, ctx)
}

// Runs a shoved header with an empty body: a try still adds its shield, a def saves an empty strike() and a with closes at once, while an if or a for has nothing inside and fizzles.
function runShovedHeader(s: FightState, i: number): void {
  const card = s.program[i]
  s.log.push({ kind: 'ran', cardUid: card.uid })
  if (s.effects.jumbled.includes(card.uid)) return fizzle(s, card, JUMBLED_REASON)
  if (card.id === 'tryExcept') s.player.shield += card.blocks ?? 0
  else if (card.id === 'defStrike') s.effects.strike = []
  else if (card.id === 'withOpen') closeWith(s, card)
  else fizzle(s, card, SHOVE_REASON)
}

// Logs that a card did nothing, and why.
function fizzle(s: FightState, card: Card, reason: string): void {
  s.log.push({ kind: 'fizzle', cardUid: card.uid, reason })
}

// Says whether a card is an if x is not None, the one first card that a nullPoint lets run.
function guardsNone(card: Card): boolean {
  return card.id === 'if' && card.condition?.subject === 'x' && card.condition.op === 'is not None'
}

// Returns the index just past the card at i and, for a header, past its whole body.
function afterBody(cards: readonly Card[], i: number): number {
  return isHeader(cards[i]) && i + 1 < cards.length ? afterBody(cards, i + 1) : i + 1
}

// Runs the card at index i of a list (the program or strike()), including its body when it is a header, unless a raise has stopped the run.
function runCard(s: FightState, cards: readonly Card[], i: number, ctx: RunContext): void {
  if (ctx.stop.at !== null) return
  const card = cards[i]
  s.log.push({ kind: 'ran', cardUid: card.uid })
  if (s.effects.jumbled.includes(card.uid)) return fizzle(s, card, JUMBLED_REASON)
  if (card.id === 'defStrike' && ctx.list === 'strike') return fizzle(s, card, LOCAL_REASON)
  if (isHeader(card) && i + 1 >= cards.length) {
    if (card.id === 'defStrike') s.effects.strike = []
    else if (card.id === 'withOpen') closeWith(s, card)
    else fizzle(s, card, FIZZLE_REASON)
    return
  }
  // Runs this header's body once, with a loop around it when the header is a loop.
  const body = (inLoop: boolean) => runCard(s, cards, i + 1, inLoop ? { ...ctx, noLoop: false } : ctx)
  // Says whether a loop should start another pass.
  const going = () => s.status === 'playing' && ctx.stop.at === null
  switch (card.id) {
    case 'print':
      return runPrint(s, cards, i)
    case 'assign':
      if (ctx.localX) return fizzle(s, card, LOCAL_REASON)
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
      if (ctx.noLoop) return fizzle(s, card, BREAK_IN_DEF_REASON)
      s.bug.looping = false
      s.log.push({ kind: 'loopBroken' })
      return
    case 'if':
      if (conditionHolds(s, card.condition ?? DEFAULT_CONDITION, ctx)) body(false)
      return
    case 'for':
      for (let r = 0; r < (card.repeat ?? 0) && going(); r++) body(true)
      return
    case 'forHits': {
      const passes = s.hits + (card.items ?? 1) - 1
      for (let r = 0; r < passes && going(); r++) body(true)
      return
    }
    case 'tryExcept':
      s.player.shield += card.blocks ?? 0
      body(false)
      return
    case 'defStrike':
      s.effects.strike = cards.slice(i + 1, afterBody(cards, i + 1)).map((c, k) => saveForStrike(c, printsX(cards, i + 1 + k)))
      return
    case 'raiseInterrupt':
      if (s.effects.interrupt !== 'justSkipped') s.effects.interrupt = 'pending'
      ctx.stop.at = ctx.list === 'program' ? i : -1
      return
    case 'withOpen':
      body(false)
      closeWith(s, card)
      return
    case 'fall':
      hitBug(s, fallDamage(card.value ?? 0))
      return
    case 'sumHand':
      if (s.hand.length === 0) return fizzle(s, card, EMPTY_HAND_REASON)
      hitBug(s, (card.damage ?? 0) * s.hand.length)
      return
  }
}

// Ends a with block, whatever its body did: every plate on the player is cleared, the upgrade's shield is added, and the log says what it cleared.
function closeWith(s: FightState, card: Card): void {
  const plates = s.player.plates
  const shield = card.blocks ?? 0
  s.player.plates = 0
  s.player.shield += shield
  s.log.push({ kind: 'closed', cardUid: card.uid, plates, shield })
}

// Copies a card into strike() with its uid marked strike:, and for a print, whether it was written as print(x).
function saveForStrike(card: Card, readsX: boolean): Card {
  const saved: Card = { ...structuredClone(card), uid: STRIKE_PREFIX + card.uid }
  if (card.id === 'print' && readsX) saved.readsX = true
  return saved
}

// Says whether the print at index i is print(x): an earlier assign card in the same list, or one before it in the program that def strike() saved it from.
function printsX(cards: readonly Card[], i: number): boolean {
  return cards[i].readsX === true || cards.slice(0, i).some((c) => c.id === 'assign')
}

// Runs a print: as print(x) it deals x when it runs (or raises a NameError if x is gone), the way Python reads a global; otherwise its own damage. Under an armed vanish a print that would deal damage misses instead.
function runPrint(s: FightState, cards: readonly Card[], i: number): void {
  const x = printsX(cards, i)
  if (x && s.player.vars.x === null) return void s.log.push({ kind: 'nameError' })
  const amount = x ? (s.player.vars.x ?? 0) : (cards[i].damage ?? 0)
  if (s.effects.vanish && amount > 0) return void s.log.push({ kind: 'missed', cardUid: cards[i].uid, reason: VANISH_REASON })
  hitBug(s, amount)
}

// Says whether an if card's condition is true right now; a missing x never passes a comparison, and x read inside a strike() that makes x local is read before its assign, Python's UnboundLocalError (the local kind of NameError).
function conditionHolds(s: FightState, c: Condition, ctx: RunContext): boolean {
  if (c.subject === 'x' && ctx.localX) {
    s.log.push({ kind: 'nameError', local: true })
    return false
  }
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

// Runs the bug's turn: skipped whole after a raise (no lap, no heal, no intent, the same intent next time); otherwise a new lap (with a heal while looping), then its current intent, then moves on to its next one; returns the intent it used.
function bugTurn(s: FightState, rng: Rng): Intent | undefined {
  if (s.effects.interrupt === 'pending') {
    s.effects.interrupt = 'justSkipped'
    s.log.push({ kind: 'interrupted' })
    return undefined
  }
  s.effects.interrupt = null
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
    case 'stack':
      s.player.plates += 1
      s.log.push({ kind: 'plate', plates: s.player.plates })
      break
    case 'topple':
      topple(s, intent.perPlate)
      break
    case 'vanish':
      s.effects.vanish = true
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

// Topples the player's plates: the pile clears, then each plate lands as its own hit of perPlate (a shield point catches one plate), stopping if the player falls; with no plates nothing hits.
function topple(s: FightState, perPlate: number): void {
  const plates = s.player.plates
  s.log.push({ kind: 'topple', plates, perPlate })
  s.player.plates = 0
  for (let p = 0; p < plates && s.status === 'playing'; p++) hitPlayer(s, perPlate)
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
