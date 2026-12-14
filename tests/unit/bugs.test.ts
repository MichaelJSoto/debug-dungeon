/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Unit tests for the four floor 1 bugs: their data, intent text and the effect each intent has on a fight.
 * Decision: Every test uses a five-card deck, so the whole deck is the hand on every turn and plays never depend on shuffle order; only the slug's pick is random, and it is checked against a mirror rng.
 */
import { expect, test } from 'vitest'
import { BUGS } from '../../src/core/bugs.ts'
import type { BugId } from '../../src/core/bugs.ts'
import { makeCard } from '../../src/core/cards.ts'
import type { Card } from '../../src/core/cards.ts'
import { endTurn, playCard, startFight } from '../../src/core/fight.ts'
import type { FightState } from '../../src/core/fight.ts'
import { createRng } from '../../src/core/rng.ts'
import type { Rng } from '../../src/core/rng.ts'

/** An if card that only runs its body when x holds a value. */
const X_IS_NOT_NONE = { subject: 'x', op: 'is not None' } as const

// Starts a fight against one of the floor 1 bugs with a full-HP player and the given deck.
function start(bug: BugId, cards: Card[], rng: Rng = createRng('bugs')): FightState {
  return startFight(BUGS[bug], cards, { hp: 40, maxHp: 40 }, rng)
}

// Builds a deck of n print cards with the uids c0, c1, c2 and so on.
function prints(n: number): Card[] {
  return Array.from({ length: n }, (_, i) => makeCard('print', `c${i}`))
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

// Ends a turn with whatever is in the program, using a throwaway rng.
function end(state: FightState): FightState {
  return endTurn(state, createRng('t'))
}

// Checks that after the beetle's nullPoint the first card of the next program fizzles with a reason naming the if x is not None guard, the second still deals 3, and the effect then clears.
test('beetle nullPoint cancels the first card', () => {
  let s = start('nullPointerBeetle', prints(5))
  expect(s.bug.hp).toBe(20)
  s = end(s)
  expect(s.player.hp).toBe(34)
  s = end(s)
  expect(s.effects.nullPoint).toBe(true)
  s = end(play(s, 'c0', 'c1'))
  expect(s.bug.hp).toBe(17)
  expect(s.log).toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: 'c0' }))
  expect(s.log.filter((e) => e.kind === 'fizzle')).toHaveLength(1)
  expect(s.log.find((e) => e.kind === 'fizzle')).toMatchObject({ reason: expect.stringContaining('if x is not None') })
  expect(s.effects.nullPoint).toBe(false)
  expect(s.player.hp).toBe(28)
})

// Checks that an if x is not None as the first card runs normally under nullPoint, so its print and the next one deal 3 each.
test('beetle nullPoint is cancelled by if x is not None', () => {
  const cards = [
    makeCard('assign', 'c0'),
    makeCard('if', 'c1', { condition: X_IS_NOT_NONE }),
    makeCard('print', 'c2'),
    makeCard('print', 'c3'),
    makeCard('print', 'c4'),
  ]
  let s = end(play(start('nullPointerBeetle', cards), 'c0'))
  expect(s.player.vars.x).toBe(5)
  s = end(s)
  expect(s.effects.nullPoint).toBe(true)
  const logStart = s.log.length
  s = end(play(s, 'c1', 'c2', 'c3'))
  expect(s.bug.hp).toBe(14)
  expect(s.log.slice(logStart).filter((e) => e.kind === 'fizzle')).toEqual([])
  expect(s.effects.nullPoint).toBe(false)
})

// Checks that slime jumbles the one card the rng picks from the new hand, that it costs Compute but deals nothing, and that the jumble clears next turn.
test('slug jumbles exactly one card chosen by the rng', () => {
  const cards = prints(5)
  const rng = createRng('slime')
  let s = start('syntaxSlug', cards, rng)
  s = endTurn(s, rng)
  expect(s.player.hp).toBe(36)
  expect(s.effects.jumbled).toEqual([])
  s = endTurn(s, rng)
  const mirror = createRng('slime')
  mirror.shuffle(cards) // startFight shuffles the deck
  mirror.shuffle(cards) // turn 1 reshuffles five cards from the discard
  mirror.shuffle(cards) // turn 2 reshuffles five cards from the discard
  const expected = mirror.pick(s.hand).uid
  expect(s.effects.jumbled).toEqual([expected])
  const played = play(s, expected)
  expect(played.player.compute).toBe(2)
  const after = endTurn(played, rng)
  expect(after.bug.hp).toBe(16)
  expect(after.log).toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: expected }))
  expect(after.effects.jumbled).toEqual([])
})

// Checks that rename wipes x, so a later print(x) logs a NameError and deals 0 where it dealt 5 before.
test('termite rename makes print(x) a NameError for 0 damage', () => {
  const cards = [
    makeCard('assign', 'c0'),
    makeCard('print', 'c1'),
    makeCard('if', 'c2', { condition: X_IS_NOT_NONE }),
    makeCard('assign', 'c3'),
    makeCard('print', 'c4'),
  ]
  let s = end(play(start('typoTermite', cards), 'c0', 'c1'))
  expect(s.bug.hp).toBe(13)
  expect(s.player.vars.x).toBe(null)
  s = end(play(s, 'c2', 'c3', 'c4'))
  expect(s.bug.hp).toBe(13)
  expect(s.log).toContainEqual({ kind: 'nameError' })
  expect(s.player.hp).toBe(35)
})

// Checks that the looping moth heals 2 at the start of each bug turn (no second heal from its loopHeal intent), capped at its 24 max HP.
test('moth heals 2 per lap while looping', () => {
  let s = start('infiniteLoopMoth', prints(5))
  expect(s.bug.looping).toBe(true)
  s = end(play(s, 'c0', 'c1', 'c2'))
  expect(s.bug.hp).toBe(17)
  expect(s.bug.laps).toBe(1)
  s = end(s)
  expect(s.bug.hp).toBe(19)
  expect(s.player.hp).toBe(37)
  s = end(end(end(s)))
  expect(s.bug.hp).toBe(24)
  expect(s.bug.laps).toBe(5)
  expect(s.log.filter((e) => e.kind === 'heal')).toEqual([
    { kind: 'heal', target: 'bug', amount: 2 },
    { kind: 'heal', target: 'bug', amount: 2 },
    { kind: 'heal', target: 'bug', amount: 2 },
    { kind: 'heal', target: 'bug', amount: 2 },
    { kind: 'heal', target: 'bug', amount: 1 },
  ])
})

// Checks that if moth.laps > 2 holds back break until lap 3, then break stops the healing for good.
test('if moth.laps > 2 + break stops healing', () => {
  const cards = [
    makeCard('if', 'c0', { condition: { subject: 'moth.laps', op: '>', value: 2 } }),
    makeCard('break', 'c1'),
    makeCard('print', 'c2'),
    makeCard('print', 'c3'),
    makeCard('print', 'c4'),
  ]
  let s = end(play(start('infiniteLoopMoth', cards), 'c2', 'c3', 'c4'))
  expect(s.bug.hp).toBe(17)
  s = end(play(s, 'c0', 'c1'))
  expect(s.bug.looping).toBe(true)
  expect(s.bug.hp).toBe(19)
  s = end(play(s, 'c0', 'c1'))
  expect(s.bug.looping).toBe(true)
  expect(s.bug.hp).toBe(21)
  expect(s.bug.laps).toBe(3)
  s = end(play(s, 'c0', 'c1'))
  expect(s.log).toContainEqual({ kind: 'loopBroken' })
  expect(s.bug.looping).toBe(false)
  expect(s.bug.hp).toBe(21)
  s = end(play(s, 'c2', 'c3', 'c4'))
  expect(s.bug.hp).toBe(12)
  expect(s.bug.laps).toBe(5)
})

// Checks the moth's loopHeal line word for word, along with the floor 1 names, HP and intent cycles.
test('intent text matches the spec for the moth: "Looping: heals each turn, forever."', () => {
  expect(BUGS.infiniteLoopMoth.intentText.loopHeal).toBe('Looping: heals each turn, forever.')
  expect(Object.values(BUGS).map((b) => [b.id, b.name, b.hp, b.intents])).toEqual([
    ['nullPointerBeetle', 'Null Pointer Beetle', 20, [{ kind: 'attack', amount: 6 }, { kind: 'nullPoint' }]],
    ['syntaxSlug', 'Syntax Slug', 16, [{ kind: 'attack', amount: 4 }, { kind: 'slime' }]],
    ['typoTermite', 'Typo Termite', 18, [{ kind: 'rename' }, { kind: 'attack', amount: 5 }]],
    ['infiniteLoopMoth', 'Infinite Loop Moth', 24, [{ kind: 'loopHeal', amount: 2 }, { kind: 'attack', amount: 3 }]],
  ])
})
