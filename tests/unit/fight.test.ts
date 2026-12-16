/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.1
 * Intent: Unit tests for the card fight engine: running the program, the bug's turn, Compute, drawing and fight end, and that a fight replays the same against every kind of bug.
 * Decision: Most tests use a five-card deck so the opening hand is the whole deck and plays never depend on shuffle order, and every number is the exact value from the card and bug rules.
 */
import { expect, test } from 'vitest'
import { BUGS } from '../../src/core/bugs.ts'
import type { BugDef } from '../../src/core/bugs.ts'
import { makeCard } from '../../src/core/cards.ts'
import type { Card, CardId } from '../../src/core/cards.ts'
import { endTurn, playCard, startFight, takeBack } from '../../src/core/fight.ts'
import type { FightState } from '../../src/core/fight.ts'
import { createRng } from '../../src/core/rng.ts'

// Builds the test bug: 30 HP by default, attacking for 5 every turn.
function dummy(hp = 30): BugDef {
  return { id: 'dummy', hp, intents: [{ kind: 'attack', amount: 5 }] } as unknown as BugDef
}

// Builds a deck from card ids, giving each card the uid c0, c1, c2 and so on.
function deck(ids: CardId[]): Card[] {
  return ids.map((id, i) => makeCard(id, `c${i}`))
}

// Starts a fight against the test bug with a full-HP player and a seeded rng.
function start(ids: CardId[], opts: { bugHp?: number; playerHp?: number; seed?: string } = {}): FightState {
  const hp = opts.playerHp ?? 40
  return startFight(dummy(opts.bugHp), deck(ids), { hp, maxHp: 40 }, createRng(opts.seed ?? 'fight'))
}

// Plays each card by uid in order, failing the test if any play is rejected.
function play(state: FightState, ...uids: string[]): FightState {
  for (const uid of uids) {
    const result = playCard(state, uid)
    if (!result.ok) throw new Error(`play ${uid} rejected: ${result.reason}`)
    state = result.state
  }
  return state
}

// Freezes an object and everything inside it, so any mutation throws.
function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

// Checks that one print card takes 3 HP off the bug.
test('print deals 3', () => {
  const s = endTurn(play(start(['print', 'print', 'print', 'print', 'print']), 'c0'), createRng('t'))
  expect(s.bug.hp).toBe(27)
})

// Checks that a for card runs the print under it three times.
test('for + print deals 9', () => {
  const s = endTurn(play(start(['for', 'print', 'print', 'print', 'print']), 'c0', 'c1'), createRng('t'))
  expect(s.bug.hp).toBe(21)
})

// Checks that print deals the stored x (5) once an assign card ran before it.
test('assign then print deals 5', () => {
  const s = endTurn(play(start(['assign', 'print', 'print', 'print', 'print']), 'c0', 'c1'), createRng('t'))
  expect(s.bug.hp).toBe(25)
  expect(s.player.vars.x).toBe(5)
})

// Checks that if bug.hp < 10 lets squash defeat a bug at 9 HP.
test('if bug.hp < 10 + squash defeats a bug at 9 HP and does nothing at 12 HP', () => {
  const ids: CardId[] = ['if', 'squash', 'print', 'print', 'print']
  const low = endTurn(play(start(ids, { bugHp: 9 }), 'c0', 'c1'), createRng('t'))
  expect(low.bug.hp).toBe(0)
  expect(low.status).toBe('won')
  expect(low.log).toContainEqual({ kind: 'squashed' })
  const high = endTurn(play(start(ids, { bugHp: 12 }), 'c0', 'c1'), createRng('t'))
  expect(high.bug.hp).toBe(12)
  expect(high.status).toBe('playing')
})

// Checks that squash with no if in front deals 1 to a bug at 10 HP or more.
test('squash alone deals 1 to a bug at 12 HP', () => {
  const s = endTurn(play(start(['squash', 'print', 'print', 'print', 'print'], { bugHp: 12 }), 'c0'), createRng('t'))
  expect(s.bug.hp).toBe(11)
})

// Checks that try gives 1 shield, still runs its body, and the shield cancels the bug's 5-damage attack.
test('tryExcept blocks the next attack', () => {
  const s = endTurn(play(start(['tryExcept', 'print', 'print', 'print', 'print']), 'c0', 'c1'), createRng('t'))
  expect(s.bug.hp).toBe(27)
  expect(s.player.hp).toBe(40)
  expect(s.player.shield).toBe(0)
  expect(s.log).toContainEqual({ kind: 'blocked' })
  const next = endTurn(s, createRng('t'))
  expect(next.player.hp).toBe(35)
})

// Checks that a for card (cost 2) is rejected with 1 Compute left and the state stays exactly as it was.
test('cannot play a 2-cost card with 1 Compute and state is unchanged', () => {
  const s = play(start(['print', 'print', 'for', 'print', 'print']), 'c0', 'c1')
  expect(s.player.compute).toBe(1)
  const before = structuredClone(s)
  const result = playCard(s, 'c2')
  expect(result).toEqual({ ok: false, reason: 'not_enough_compute' })
  expect(s).toEqual(before)
})

// Checks that when the draw pile runs out mid-draw, the discard is shuffled into it with the rng.
test('empty draw pile reshuffles the discard with the rng', () => {
  const cards = deck(['print', 'print', 'print', 'print', 'print', 'print', 'print'])
  const rng = createRng('reshuffle')
  const s = startFight(dummy(), cards, { hp: 40, maxHp: 40 }, rng)
  const mirror = createRng('reshuffle')
  const order = mirror.shuffle(cards)
  expect(s.hand.map((c) => c.uid)).toEqual(order.slice(0, 5).map((c) => c.uid))
  expect(s.draw.map((c) => c.uid)).toEqual(order.slice(5).map((c) => c.uid))
  const after = endTurn(s, rng)
  const reshuffled = mirror.shuffle(order.slice(0, 5))
  expect(after.hand.map((c) => c.uid)).toEqual([...order.slice(5), ...reshuffled.slice(0, 3)].map((c) => c.uid))
  expect(after.draw.map((c) => c.uid)).toEqual(reshuffled.slice(3).map((c) => c.uid))
  expect(after.discard).toEqual([])
  expect(after.player.compute).toBe(3)
  expect(after.turn).toBe(2)
})

// Checks that two fights with the same seed and the same plays end in identical states, against the test bug and each floor 2 card bug.
test.each([
  ['the test bug', dummy(60)],
  ['the Indentation Imp', BUGS.indentationImp],
  ['the Race Condition Rats', BUGS.raceConditionRats],
])('same seed and same plays give identical state against %s', (_, bug) => {
  const ids: CardId[] = ['for', 'print', 'assign', 'if', 'tryExcept', 'squash', 'print', 'break', 'print', 'assign']
  // Plays the first card in hand each turn and ends three turns, all on one rng.
  const runFight = () => {
    const rng = createRng('same')
    let s = startFight({ ...bug, hp: 60 }, deck(ids), { hp: 40, maxHp: 40 }, rng)
    for (let t = 0; t < 3; t++) {
      const result = playCard(s, s.hand[0].uid)
      if (result.ok) s = result.state
      s = endTurn(s, rng)
    }
    return s
  }
  const a = runFight()
  expect(a.turn).toBe(4)
  expect(a).toEqual(runFight())
})

// Checks that the bug reaching 0 HP wins the fight, skips the bug's turn and stops further plays.
test('bug at 0 HP sets status won', () => {
  const s = endTurn(play(start(['print', 'print', 'print', 'print', 'print'], { bugHp: 3 }), 'c0', 'c1'), createRng('t'))
  expect(s.bug.hp).toBe(0)
  expect(s.status).toBe('won')
  expect(s.player.hp).toBe(40)
  expect(s.log.filter((e) => e.kind === 'damage')).toEqual([{ kind: 'damage', target: 'bug', amount: 3 }])
  expect(playCard(s, s.hand[0].uid)).toEqual({ ok: false, reason: 'fight_over' })
})

// Checks that the bug's 5-damage attack on a 5-HP player loses the fight.
test('player at 0 HP sets status lost', () => {
  const s = endTurn(start(['print', 'print', 'print', 'print', 'print'], { playerHp: 5 }), createRng('t'))
  expect(s.player.hp).toBe(0)
  expect(s.status).toBe('lost')
})

// Checks that playCard, takeBack and endTurn leave a deep-frozen input exactly as it was.
test('playCard and endTurn do not mutate their input', () => {
  const s = deepFreeze(play(start(['tryExcept', 'print', 'assign', 'for', 'print']), 'c2'))
  const snapshot = structuredClone(s)
  const played = playCard(s, 'c0')
  expect(played.ok).toBe(true)
  if (played.ok) deepFreeze(played.state)
  const back = takeBack(played.ok ? played.state : s, 'c0')
  expect(back.hand.map((c) => c.uid)).toContain('c0')
  const ended = endTurn(s, createRng('t'))
  expect(ended.bug.hp).toBe(30)
  expect(s).toEqual(snapshot)
})
