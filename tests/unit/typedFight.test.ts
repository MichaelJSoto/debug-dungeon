/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.10
 * Intent: Checks the typed round rules: moving through a room's challenges, the damage a wrong answer costs, the checks left, hints, clean-code bonuses and the code the editor starts with.
 * Decision: Round results are built by hand here, so these rules are tested in Node with no Python and no browser. Version 1.2 (stage 5): the typed fight rules read only the words-free rules table, so the challenge words stay out of the first screen; a test reads the source to hold that. Version 1.3 (stage 5): floor 3's three behavior rules read in plain words too, the recursion rule naming the function from the challenge's own check. Version 1.4 (stage 5, Task 8): the Memory Leak's miss cost rises by 2 for every miss in the fight (5, 7, 9 across its three rounds), under the per-attempt rule and the per-failed-test rule alike, while every other typed fight keeps its flat cost and counts its misses only for the record. Version 1.5 (stage 5, Task 9): the Rubber Duck can be asked once about each failed run or error, never about a timeout, a blocked import or a pass, every new result clears the asked flag, and asking leaves the clean-code bonuses alone. Version 1.6 (stage 5, Task 10 fix): asking keeps the code the run was sent with beside the flag, an ask with no code keeps none, and every new result clears both. Version 1.7 (stage 5, Task 12 fix round 1): the Leak's tuned numbers, misses cost 4, 5, 6 (a rise of 1). Version 1.8 (stage 5 leftovers): the recursion rule reads "copies() uses recursion", since a helper may now do the calling. Version 1.9 (stage 6, Task 6): the comprehension rule reads "loud_parts() uses a comprehension" and "still_used() uses a comprehension", and one with no name still reads "Uses a comprehension". Version 1.10 (stage 6, Task 11 fix round 1): a round keeps hpLost, a miss's cost floored at the HP that was left, and 0 for a pass.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import type { Room } from '../../src/core/floor.ts'
import type { RoundResult } from '../../src/runner/types.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import {
  FULL_HINT_COST,
  TYPED_DAMAGE_RULE,
  applyRound,
  askDuck,
  behaviorText,
  canAskDuck,
  checksLeft,
  missCost,
  startTypedFight,
  typedBonuses,
  useHint,
} from '../../src/core/typedFight.ts'
import type { TypedFightState } from '../../src/core/typedFight.ts'
import { starterCode } from '../../src/core/starterCode.ts'

const BOSS: Room = { id: 'boss', kind: 'boss', bugId: 'logicBomb', next: [], challengeIds: ['bomb-1', 'bomb-2', 'bomb-3'] }
const TUTORIAL_ROOM: Room = { id: 'tut-t1', kind: 'typed', next: ['tut-beetle'], challengeIds: ['tutorial-t1'] }
const PLAYER = { hp: 40, maxHp: 40 }
const LEAK: Room = { id: 'f3-boss', kind: 'boss', bugId: 'memoryLeak', next: [], challengeIds: ['leak-1', 'leak-2', 'leak-3'] }

// Builds a result with the given test outcomes and behavior outcomes; its status is passed only if all of them passed.
function result(tests: boolean[], behavior: boolean[] = []): RoundResult {
  const allPassed = tests.every(Boolean) && behavior.every(Boolean)
  return {
    status: allPassed ? 'passed' : 'failed',
    tests: tests.map((passed, i) => ({ label: `test ${i + 1}`, passed, expected: '1', got: passed ? '1' : '2' })),
    behavior: behavior.map((passed) => ({ kind: 'usesIf', passed })),
    stdout: '',
  }
}

// Builds a result for a round that never got as far as the tests.
function stopped(status: 'error' | 'timeout' | 'blocked'): RoundResult {
  return { status, tests: [], behavior: [], stdout: '' }
}

// Starts a boss fight at time 0 with the default player.
function boss(): TypedFightState {
  return startTypedFight(BOSS, PLAYER, 0)
}

// Checks a fresh fight starts on the first challenge, playing, with nothing used and the bug as the speaker.
test('startTypedFight sets up the room', () => {
  const state = boss()
  expect(state).toMatchObject({
    roomId: 'boss',
    speaker: 'logicBomb',
    challengeIds: ['bomb-1', 'bomb-2', 'bomb-3'],
    index: 0,
    playerHp: 40,
    playerMaxHp: 40,
    attempts: 0,
    hints: { syntax: false, full: false },
    cleanSoFar: { noHints: true, firstTry: true, fast: true },
    challengeStartedAt: 0,
    last: null,
    status: 'playing',
    misses: 0,
    duckAsked: false,
  })
})

// Checks a typed room with no bug is posed by the senior dev.
test('a tutorial typed room is posed by the senior dev', () => {
  expect(startTypedFight(TUTORIAL_ROOM, PLAYER, 0).speaker).toBe('seniorDev')
})

// Checks wrong answers cost one hit per attempt by default.
test('the default damage rule is per attempt', () => {
  expect(TYPED_DAMAGE_RULE).toBe('perAttempt')
})

// Checks a pass moves on to the next challenge with fresh attempts, hints and start time.
test('a passed round clears the challenge and moves to the next', () => {
  let state = useHint(boss(), 'syntax')
  state = applyRound(state, result([false, true, true], [true]), 1000).state
  const out = applyRound(state, result([true, true, true], [true]), 5000)
  expect(out.cleared).toBe(true)
  expect(out.damage).toBe(0)
  expect(out.state.index).toBe(1)
  expect(out.state.attempts).toBe(0)
  expect(out.state.hints).toEqual({ syntax: false, full: false })
  expect(out.state.challengeStartedAt).toBe(5000)
  expect(out.state.status).toBe('playing')
})

// Checks passing the last challenge wins the fight.
test('clearing the last challenge sets status won', () => {
  let state = boss()
  for (let i = 0; i < 3; i++) state = applyRound(state, result([true]), 1000 * (i + 1)).state
  expect(state.status).toBe('won')
  expect(state.index).toBe(2)
})

// Checks per attempt costs the challenge's damage once, however many tests failed.
test('perAttempt: a failed bomb-1 round deals 6 whatever the number of failed tests', () => {
  const one = applyRound(boss(), result([false, true, true], [true]), 1000, 'perAttempt')
  const three = applyRound(boss(), result([false, false, false], [false]), 1000, 'perAttempt')
  expect(one.damage).toBe(6)
  expect(three.damage).toBe(6)
  expect(one.state.playerHp).toBe(34)
  expect(one.cleared).toBe(false)
})

// Checks per failed test costs the challenge's damage once for each failed test.
test('perFailedTest: 2 failed tests on bomb-1 deal 12', () => {
  const out = applyRound(boss(), result([false, false, true], [true]), 1000, 'perFailedTest')
  expect(out.damage).toBe(12)
  expect(out.state.playerHp).toBe(28)
})

// Checks a round that crashed, ran too long or was blocked costs exactly one hit under either rule.
test('error, timeout and blocked rounds deal one hit under both rules', () => {
  for (const status of ['error', 'timeout', 'blocked'] as const) {
    expect(applyRound(boss(), stopped(status), 1000, 'perAttempt').damage).toBe(6)
    expect(applyRound(boss(), stopped(status), 1000, 'perFailedTest').damage).toBe(6)
  }
})

// Checks a hit bigger than the player's HP ends the fight at 0, never below.
test('HP 5 and a 6 damage hit sets status lost and HP 0', () => {
  const state = startTypedFight(BOSS, { hp: 5, maxHp: 40 }, 0)
  const out = applyRound(state, result([false]), 1000)
  expect(out.state.playerHp).toBe(0)
  expect(out.state.status).toBe('lost')
})

// Checks a round sent after the fight ended changes nothing and costs nothing.
test('a round after the fight is over changes nothing', () => {
  const lost = applyRound(startTypedFight(BOSS, { hp: 5, maxHp: 40 }, 0), result([false]), 1000).state
  const out = applyRound(lost, result([true]), 2000)
  expect(out.state).toBe(lost)
  expect(out.damage).toBe(0)
  expect(out.cleared).toBe(false)
})

// Checks a fresh boss counts every value test and behavior check in all three rounds: 4 + 6 + 5.
test('checksLeft on a fresh boss room counts every check in bomb-1, bomb-2 and bomb-3', () => {
  expect(checksLeft(boss())).toBe(15)
})

// Checks the count follows only the latest attempt, so a test passed once and failed later counts again.
test('checksLeft drops as tests pass and never counts a test that passed in an older attempt', () => {
  let state = applyRound(boss(), result([false, false, true], [true]), 1000).state
  expect(checksLeft(state)).toBe(2 + 11)
  state = applyRound(state, result([true, false, false], [false]), 2000).state
  expect(checksLeft(state)).toBe(3 + 11)
  state = applyRound(state, result([true, true, true], [true]), 3000).state
  expect(checksLeft(state)).toBe(11)
})

// Checks a round that never reached the tests leaves every check of that challenge counted.
test('checksLeft counts every check after an error', () => {
  const state = applyRound(boss(), stopped('error'), 1000).state
  expect(checksLeft(state)).toBe(15)
})

// Checks a won fight has no checks left.
test('checksLeft is 0 once the fight is won', () => {
  let state = boss()
  for (let i = 0; i < 3; i++) state = applyRound(state, result([true]), 1000).state
  expect(checksLeft(state)).toBe(0)
})

// Checks needing a second try on any challenge loses the first-try bonus for the fight.
test('a second attempt clears firstTry', () => {
  let state = applyRound(boss(), result([true]), 1000).state
  expect(state.cleanSoFar.firstTry).toBe(true)
  state = applyRound(state, result([false]), 2000).state
  expect(state.cleanSoFar.firstTry).toBe(true)
  state = applyRound(state, result([true]), 3000).state
  expect(state.cleanSoFar.firstTry).toBe(false)
})

// Checks the full hint loses the no-hints bonus and the syntax hint does not.
test('a full hint clears noHints', () => {
  const syntax = useHint(boss(), 'syntax')
  expect(syntax.hints.syntax).toBe(true)
  expect(syntax.cleanSoFar.noHints).toBe(true)
  const full = useHint(syntax, 'full')
  expect(full.hints.full).toBe(true)
  expect(full.cleanSoFar.noHints).toBe(false)
})

// Checks the full hint's price in Bug Bounty.
test('a full hint costs 10 Bug Bounty', () => {
  expect(FULL_HINT_COST).toBe(10)
})

// Checks the speed bonus is lost when a challenge takes more than 60 seconds from its own start.
test('passing at 61 s clears fast', () => {
  const at60 = applyRound(boss(), result([true]), 60_000).state
  expect(at60.cleanSoFar.fast).toBe(true)
  const at61 = applyRound(at60, result([true]), 60_000 + 61_000).state
  expect(at61.cleanSoFar.fast).toBe(false)
})

// Checks the fight's bonuses are the clean-code flags it kept.
test('typedBonuses reports what every challenge earned', () => {
  let state = boss()
  for (let i = 0; i < 3; i++) state = applyRound(state, result([true]), 1000 * (i + 1)).state
  expect(typedBonuses(state)).toEqual({ noHints: true, firstTry: true, fast: true })
  const hinted = useHint(boss(), 'full')
  expect(typedBonuses(hinted)).toEqual({ noHints: false, firstTry: true, fast: true })
})

// Checks a function challenge opens with its def line and an indented empty line.
test('starterCode for tutorial-t1 is "def add_bonus(text):\\n    "', () => {
  expect(starterCode(PYTHON_CHALLENGES['tutorial-t1'])).toBe('def add_bonus(text):\n    ')
})

// Checks a printed-output challenge opens with an empty editor.
test('starterCode for spider-range is empty', () => {
  expect(starterCode(PYTHON_CHALLENGES['spider-range'])).toBe('')
})

// Checks each behavior rule reads in plain words, naming the library call by its own name.
test("behaviorText for bomb-2's noLibraryCall says sum()", () => {
  const bomb2 = PYTHON_CHALLENGES['bomb-2']
  expect(behaviorText({ kind: 'noLibraryCall' }, bomb2)).toBe("Doesn't call sum()")
  expect(behaviorText({ kind: 'usesLoop' }, bomb2)).toBe('Uses a loop')
  expect(behaviorText({ kind: 'usesIf' }, PYTHON_CHALLENGES['bomb-1'])).toBe('Uses an if')
})

// Checks the three floor 2 behavior rules read in plain words, the call rule naming both functions from the challenge's own check.
test('behaviorText names the floor 2 rules', () => {
  expect(behaviorText({ kind: 'usesTry' }, PYTHON_CHALLENGES['toad-flies'])).toBe('Uses try')
  expect(behaviorText({ kind: 'noGlobal' }, PYTHON_CHALLENGES['creep-grow'])).toBe("Doesn't use global or nonlocal")
  expect(behaviorText({ kind: 'callsFunction' }, PYTHON_CHALLENGES['hydra-2'])).toBe('bites() calls bite()')
})

// Checks the three floor 3 behavior rules read in plain words, the recursion and comprehension rules naming the function they look in.
test('behaviorText names the floor 3 rules', () => {
  expect(behaviorText({ kind: 'usesRecursion' }, PYTHON_CHALLENGES['wraith-copies'])).toBe('copies() uses recursion')
  expect(behaviorText({ kind: 'usesRecursion' }, PYTHON_CHALLENGES['leak-3'])).toBe('count_leaks() uses recursion')
  expect(behaviorText({ kind: 'usesComprehension' }, PYTHON_CHALLENGES['golem-parts'])).toBe('loud_parts() uses a comprehension')
  expect(behaviorText({ kind: 'usesComprehension' }, PYTHON_CHALLENGES['leak-2'])).toBe('still_used() uses a comprehension')
  const unnamed = { ...PYTHON_CHALLENGES['golem-parts'], behaviorChecks: [{ kind: 'usesComprehension' as const }] }
  expect(behaviorText({ kind: 'usesComprehension' }, unnamed)).toBe('Uses a comprehension')
  expect(behaviorText({ kind: 'usesWith' }, PYTHON_CHALLENGES['ghost-lines'])).toBe('Uses a with block')
})

// Checks a round with a helper before its entry starts the editor at the helper's def line, the first one the player writes.
test('starterCode for hydra-2 opens on bite', () => {
  expect(starterCode(PYTHON_CHALLENGES['hydra-2'])).toBe('def bite(power):\n    ')
})

// Checks the rules return new state and leave the old state as it was.
test('applyRound does not mutate its input', () => {
  const state = boss()
  const before = structuredClone(state)
  applyRound(state, result([false, true, true], [true]), 1000)
  applyRound(state, result([true, true, true], [true]), 1000)
  useHint(state, 'full')
  expect(state).toEqual(before)
})

// Checks the typed fight rules import the words-free rules table and never the full challenges, so the challenge words stay out of the first screen.
test('typed fight rules read only CHALLENGE_RULES', () => {
  const source = readFileSync(new URL('../../src/core/typedFight.ts', import.meta.url), 'utf8')
  expect(source).toMatch(/import \{ CHALLENGE_RULES \} from '\.\.\/challenges\/rules\.ts'/)
  expect(source).not.toMatch(/^import (?!type\b).*challenges\/python/m)
})

// Checks the Memory Leak's misses cost 4, then 5, then 6: the cost rises by 1 for every miss in the fight, the count goes on across its rounds, and a pass costs nothing and leaves the count alone.
test('leakMissCostRises', () => {
  let state = startTypedFight(LEAK, PLAYER, 0)
  expect(missCost(state)).toBe(4)
  let round = applyRound(state, result([false, true, true], [true]), 1000)
  expect(round.damage).toBe(4)
  state = round.state
  expect(state.misses).toBe(1)
  expect(missCost(state)).toBe(5)
  round = applyRound(state, stopped('error'), 2000)
  expect(round.damage).toBe(5)
  state = round.state
  expect(missCost(state)).toBe(6)
  state = applyRound(state, result([true, true, true], [true]), 3000).state
  expect(state.index).toBe(1)
  expect(state.misses).toBe(2)
  expect(missCost(state)).toBe(6)
  round = applyRound(state, result([false, true, true, true, true], [true]), 4000)
  expect(round.damage).toBe(6)
  expect(round.state.playerHp).toBe(40 - 4 - 5 - 6)
  expect(missCost(round.state)).toBe(7)
})

// Checks the per-failed-test rule charges the rising cost once for each failed check, so the leak still rises under it.
test('the leak rises under the per-failed-test rule too', () => {
  const first = applyRound(startTypedFight(LEAK, PLAYER, 0), result([false, false, true], [true]), 1000, 'perFailedTest')
  expect(first.damage).toBe(8)
  expect(applyRound(first.state, result([false, true, true], [true]), 2000, 'perFailedTest').damage).toBe(5)
})

// Checks every other typed fight keeps its flat miss cost: the Logic Bomb's misses are counted, but the third still costs 6.
test('other typed fights keep a flat miss cost', () => {
  let state = boss()
  for (let i = 0; i < 2; i++) state = applyRound(state, result([false]), 1000).state
  expect(state.misses).toBe(2)
  expect(missCost(state)).toBe(6)
  expect(applyRound(state, result([false]), 2000).damage).toBe(6)
})

// Checks the Duck can be asked after a failed run or an error, never before any run, after a timeout, a blocked import or a pass, and only once per run until the next result.
test('canAskDuckOnlyAfterAFailedRun', () => {
  const start = boss()
  expect(start.duckAsked).toBe(false)
  expect(canAskDuck(start)).toBe(false)
  for (const status of ['timeout', 'blocked'] as const) expect(canAskDuck(applyRound(start, stopped(status), 1000).state)).toBe(false)
  expect(canAskDuck(applyRound(start, stopped('error'), 1000).state)).toBe(true)
  const failed = applyRound(start, result([true, false, true], [true]), 1000).state
  expect(canAskDuck(failed)).toBe(true)
  const asked = askDuck(failed)
  expect(asked.duckAsked).toBe(true)
  expect(canAskDuck(asked)).toBe(false)
  expect(asked.cleanSoFar).toEqual(failed.cleanSoFar)
  expect(asked.hints).toEqual(failed.hints)
  const again = applyRound(asked, result([false, false, true], [true]), 2000).state
  expect(again.duckAsked).toBe(false)
  expect(canAskDuck(again)).toBe(true)
  const cleared = applyRound(askDuck(again), result([true, true, true], [true]), 3000).state
  expect(cleared.duckAsked).toBe(false)
  expect(canAskDuck(cleared)).toBe(false)
})

// Checks askDuck keeps the asked-about run's code, an ask with no code keeps none, and every new result clears the code with the flag.
test('askDuckKeepsTheCodeUntilTheNextResult', () => {
  const failed = applyRound(boss(), result([true, false, true], [true]), 1000).state
  expect(failed.duckCode).toBeUndefined()
  const asked = askDuck(failed, 'print(1)')
  expect(asked.duckAsked).toBe(true)
  expect(asked.duckCode).toBe('print(1)')
  expect(askDuck(failed).duckCode).toBeUndefined()
  const again = applyRound(asked, result([false, false, true], [true]), 2000).state
  expect(again.duckAsked).toBe(false)
  expect(again.duckCode).toBeUndefined()
  const cleared = applyRound(askDuck(again, 'print(2)'), result([true, true, true], [true]), 3000).state
  expect(cleared.duckCode).toBeUndefined()
})

// Checks a round's HP lost is the miss's cost, or the HP left when that was less, so the screen says what a losing miss really took; a pass takes none.
test('hpLost is the miss cost, floored at the HP that was left', () => {
  const missed = applyRound(startTypedFight(LEAK, { hp: 8, maxHp: 40 }, 0), stopped('timeout'), 1000).state
  expect(missed.hpLost).toBe(4)
  const last = applyRound(missed, stopped('timeout'), 2000).state
  expect(missCost(missed)).toBe(5)
  expect(last.hpLost).toBe(4)
  expect(last.playerHp).toBe(0)
  expect(applyRound(boss(), result([true, true, true, true, true]), 1000).state.hpLost).toBe(0)
})
