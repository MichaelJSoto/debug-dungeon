/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the floor 1 card fights are winnable with the starter deck but not free.
 * Decision: A simple greedy player (break first against a looping bug, the guard first after a null pointer, then the strongest cards it can afford) plays 200 seeded fights per bug, so a balance change that makes a bug unbeatable or harmless shows up here.
 */
import { describe, expect, test } from 'vitest'
import { BUGS } from '../../src/core/bugs.ts'
import type { BugId } from '../../src/core/bugs.ts'
import { makeCard } from '../../src/core/cards.ts'
import type { Card } from '../../src/core/cards.ts'
import { endTurn, playCard, startFight } from '../../src/core/fight.ts'
import type { FightState } from '../../src/core/fight.ts'
import { createRng } from '../../src/core/rng.ts'
import { newRun } from '../../src/core/run.ts'

const SEEDS = 200
const TURN_LIMIT = 30

// Scores a card for the greedy player: higher plays first.
function score(card: Card, s: FightState): number {
  if (s.effects.jumbled.includes(card.uid)) return -100
  if (card.id === 'break') return s.bug.looping ? 100 : -100
  if (card.id === 'if' && card.condition?.op === 'is not None') return s.effects.nullPoint ? 90 : -50
  if (card.id === 'squash') return s.bug.hp < 10 ? 80 : 1
  if (card.id === 'for') return 50
  if (card.id === 'tryExcept') return 20
  if (card.id === 'print') return 30 + (card.damage ?? 0)
  return -10
}

// Plays the best affordable cards, in order, until nothing more fits.
function greedyTurn(state: FightState): FightState {
  let s = state
  for (;;) {
    const options = s.hand.filter((c) => c.cost <= s.player.compute && score(c, s) > 0).sort((a, b) => score(b, s) - score(a, s))
    const pick = options[0]
    if (!pick) return s
    const result = playCard(s, pick.uid)
    if (!result.ok) return s
    s = result.state
    if (pick.id === 'for' || pick.id === 'tryExcept' || pick.id === 'if') {
      const body = s.hand.filter((c) => c.cost <= s.player.compute && c.id === 'print').sort((a, b) => (b.damage ?? 0) - (a.damage ?? 0))[0]
      if (body) {
        const next = playCard(s, body.uid)
        if (next.ok) s = next.state
      }
    }
  }
}

// Plays one whole fight and returns how it ended and the HP the player lost.
function playFight(bugId: BugId, seed: string): { won: boolean; hpLost: number } {
  const deck: Card[] = [...newRun(seed, 'beginner').deck, makeCard('if', 'guard', { condition: { subject: 'x', op: 'is not None' } })]
  let s = startFight(BUGS[bugId], deck, { hp: 40, maxHp: 40 }, createRng(seed))
  for (let turn = 0; turn < TURN_LIMIT && s.status === 'playing'; turn++) {
    s = endTurn(greedyTurn(s), createRng(seed).fork(`turn:${turn}`))
  }
  return { won: s.status === 'won', hpLost: 40 - s.player.hp }
}

describe.each(Object.keys(BUGS) as BugId[])('%s', (bugId) => {
  const results = Array.from({ length: SEEDS }, (_, i) => playFight(bugId, `balance-${bugId}-${i}`))

  // Checks the starter deck beats the bug in at least 90% of fights.
  test('the starter deck wins at least 90% of 200 fights', () => {
    const wins = results.filter((r) => r.won).length
    expect(wins / SEEDS).toBeGreaterThanOrEqual(0.9)
  })

  // Checks the bug costs the player some HP on average, so no floor 1 fight is free.
  test('the bug takes at least 3 HP on average', () => {
    const average = results.reduce((sum, r) => sum + r.hpLost, 0) / SEEDS
    expect(average).toBeGreaterThanOrEqual(3)
  })
})
