/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.2
 * Intent: Checks every card fight is winnable with the starter deck but not free, and that a whole two-floor run is fair: a Beginner usually reaches the Spaghetti Code Hydra, and floor 2 is harder than floor 1.
 * Decision: A simple greedy player (break first against a looping bug, the guard first after a null pointer, then the strongest cards it can afford) plays 200 seeded fights per bug, so a balance change that makes a bug unbeatable or harmless shows up here. The player lives in tests/support/greedyPlayer.ts so the game flow tests drive fights the same way. The run checks play 200 seeded whole runs per difficulty with that player, answering typed rounds with their references, so they measure what the card fights and the HP a run carries do to it (spec: floor 2 must not become a wall).
 */
import { describe, expect, test } from 'vitest'
import { BUGS } from '../../src/core/bugs.ts'
import type { BugId } from '../../src/core/bugs.ts'
import { makeCard } from '../../src/core/cards.ts'
import type { Card } from '../../src/core/cards.ts'
import { endTurn, startFight } from '../../src/core/fight.ts'
import { createRng } from '../../src/core/rng.ts'
import { newRun } from '../../src/core/run.ts'
import { greedyRun, greedyTurn } from '../support/greedyPlayer.ts'

const SEEDS = 200
const TURN_LIMIT = 30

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

/** The share of Beginner runs that must reach the Hydra. */
const HYDRA_REACH_RATE = 0.6

describe('a whole two-floor run', () => {
  const beginner = Array.from({ length: SEEDS }, (_, i) => greedyRun(`balance-run-beginner-${i}`, 'beginner'))
  const student = Array.from({ length: SEEDS }, (_, i) => greedyRun(`balance-run-student-${i}`, 'student'))

  // Checks the greedy player, typing each round's reference, reaches the Hydra in at least 60% of 200 Beginner runs.
  test('beginnerUsuallyReachesTheHydra', () => {
    const reached = beginner.filter((r) => r.reachedHydra).length
    expect(reached / SEEDS).toBeGreaterThanOrEqual(HYDRA_REACH_RATE)
  })

  // Checks fewer Student runs finish floor 2 than floor 1, and a run that starts floor 2 finishes it less often than a run finishes floor 1.
  test('studentFloor2IsHarderThanFloor1', () => {
    const floor1 = student.filter((r) => r.clearedFloor1).length
    const floor2 = student.filter((r) => r.clearedFloor2).length
    expect(floor2).toBeLessThan(floor1)
    expect(floor2 / floor1).toBeLessThan(floor1 / SEEDS)
  })

  // Checks no run gets stuck: every one of the 400 ends won or lost.
  test('every greedy run ends', () => {
    expect([...beginner, ...student].every((r) => r.outcome !== 'stuck')).toBe(true)
  })
})
