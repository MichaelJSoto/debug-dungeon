/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: A simple scripted card player shared by the balance test and the game flow tests, so both drive fights the same way.
 * Decision: It plays break first against a looping bug, the guard first after a null pointer, then the strongest cards it can afford, and gives a header its best print as the body; it is a test stand-in for a sensible player, not game AI.
 */
import type { Card } from '../../src/core/cards.ts'
import { playCard } from '../../src/core/fight.ts'
import type { FightState } from '../../src/core/fight.ts'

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
