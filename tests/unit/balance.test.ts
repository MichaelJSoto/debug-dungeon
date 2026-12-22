/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.6
 * Intent: Checks every card fight is winnable with the starter deck but not free, and that a whole three-floor run is fair whatever route it takes: a Beginner usually reaches the Spaghetti Code Hydra and, from floor 3, the Memory Leak, a Student usually beats floor 3, and each floor is harder than the one before.
 * Decision: A simple greedy player (break first against a looping bug, the guard first after a null pointer, then the strongest cards it can afford) plays 200 seeded fights per bug, so a balance change that makes a bug unbeatable or harmless shows up here. The player lives in tests/support/greedyPlayer.ts so the game flow tests drive fights the same way. The run checks play 200 seeded whole runs per difficulty with that player, answering typed rounds with their references, so they measure what the card fights and the HP a run carries do to it (spec: floor 2 must not become a wall). Version 1.3 (stage 5, Task 12): runs are three floors long. The scripted player plays floors 1 and 2 exactly as in stage 4, so floor1And2NumbersUnchanged holds them to stage 4's measured counts for these seeds (the seeds are fixed, so the counts are exact), and eachFloorHarderThanTheLast adds floor 3: fewer runs finish it than floor 2, and a run that starts it finishes it less often than a run that starts floor 2 finishes that. Version 1.4 (stage 5, Task 12 fix round 1): the two floor 3 bars join the suite (spec section 7): a Beginner who reaches floor 3 reaches the Memory Leak in at least 60% of those runs, and a Student who reaches floor 3 beats it in at least 50%. They pass once floor 3 fights floor 2 strength Imp and Rats with lighter Ogre, Heisenbug, elite and Leak numbers. Version 1.5 (stage 6, Task 10): the scripted player now picks its route by the floor's seed on every floor, so floors 1 and 2 no longer play stage 4's first route and floor1And2NumbersUnchanged is gone; a new test holds that it takes both the first room ahead and a later one on floors 1 and 2, and the bars above hold the balance instead. No game number changed. With mixed routes, for these 200 seeds per difficulty: a Beginner reaches the Hydra in 127 (63.5%, bar 60%), finishes floor 1 in 199 and floor 2 in 127, and of the 127 that reach floor 3, 97 reach the Memory Leak (76.4%, bar 60%) and 62 beat it; a Student finishes floor 1 in 198 (99%), floor 2 in 123 (62.1% of those that started it) and floor 3 in 69 (56.1% of the 123 that reached it, bar 50%), so each floor is harder than the last; every run ends. Version 1.6 (stage 6, final review): floor 2 gets a floor of its own: a Student who clears floor 1 must clear floor 2 in at least half of those runs (measured 123 of 198, 62%), so a change that makes floor 2 a wall shows up here and not only as floor 3's numbers dropping.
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

describe('a whole three-floor run', () => {
  const beginner = Array.from({ length: SEEDS }, (_, i) => greedyRun(`balance-run-beginner-${i}`, 'beginner'))
  const student = Array.from({ length: SEEDS }, (_, i) => greedyRun(`balance-run-student-${i}`, 'student'))

  // Checks the greedy player, typing each round's reference, reaches the Hydra in at least 60% of 200 Beginner runs.
  test('beginnerUsuallyReachesTheHydra', () => {
    const reached = beginner.filter((r) => r.reachedHydra).length
    expect(reached / SEEDS).toBeGreaterThanOrEqual(HYDRA_REACH_RATE)
  })

  // Checks each floor is harder than the one before for a Student: fewer runs finish it, and a run that starts it finishes it less often than a run that starts the floor before finishes that one.
  test('eachFloorHarderThanTheLast', () => {
    const floor1 = student.filter((r) => r.clearedFloor1).length
    const floor2 = student.filter((r) => r.clearedFloor2).length
    const floor3 = student.filter((r) => r.clearedFloor3).length
    expect(floor2).toBeLessThan(floor1)
    expect(floor2 / floor1).toBeLessThan(floor1 / SEEDS)
    expect(floor3).toBeLessThan(floor2)
    expect(floor3 / floor2).toBeLessThan(floor2 / floor1)
  })

  /** The share of Student runs that clear floor 1 which must also clear floor 2, so floor 2 is harder without being a wall. */
  const FLOOR_2_CLEAR_RATE = 0.5

  // Checks a Student who clears floor 1 also clears floor 2 in at least 50% of those runs.
  test('studentUsuallyClearsFloor2', () => {
    const floor1 = student.filter((r) => r.clearedFloor1).length
    const floor2 = student.filter((r) => r.clearedFloor2).length
    expect(floor2 / floor1).toBeGreaterThanOrEqual(FLOOR_2_CLEAR_RATE)
  })

  /** The share of Beginner runs that reach floor 3 which must reach the Memory Leak (spec section 7). */
  const LEAK_REACH_RATE = 0.6
  /** The share of Student runs that reach floor 3 which must beat the Memory Leak (spec section 7). */
  const FLOOR_3_WIN_RATE = 0.5

  // Checks a Beginner who reaches floor 3 gets to the Memory Leak in at least 60% of those runs.
  test('beginnerReachesLeakFromFloor3', () => {
    const onFloor3 = beginner.filter((r) => r.clearedFloor2)
    expect(onFloor3.filter((r) => r.reachedLeak).length / onFloor3.length).toBeGreaterThanOrEqual(LEAK_REACH_RATE)
  })

  // Checks a Student who reaches floor 3 beats the Memory Leak in at least 50% of those runs.
  test('studentBeatsFloor3', () => {
    const onFloor3 = student.filter((r) => r.clearedFloor2)
    expect(onFloor3.filter((r) => r.clearedFloor3).length / onFloor3.length).toBeGreaterThanOrEqual(FLOOR_3_WIN_RATE)
  })

  // Checks the balance player picks its route by the seed on floors 1 and 2 as well as floor 3: across the 200 seeds of each difficulty it takes both the first room ahead and a later one where a floor offers a choice.
  test('the balance player takes more than one route on floors 1 and 2 across the 200 seeds', () => {
    for (const runs of [beginner, student]) {
      for (const floor of [1, 2]) {
        const picks = runs.flatMap((r) => r.choices.filter((c) => c.floor === floor && c.of > 1).map((c) => c.index))
        expect(picks).toContain(0)
        expect(picks.some((i) => i > 0)).toBe(true)
      }
    }
  })

  // Checks no run gets stuck: every one of the 400 ends won or lost.
  test('every greedy run ends', () => {
    expect([...beginner, ...student].every((r) => r.outcome !== 'stuck')).toBe(true)
  })
})
