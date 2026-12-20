/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.9
 * Intent: Unit tests for the card fight engine: running the program, the bug's turn, Compute, drawing and fight end, that a fight replays the same against every kind of bug, that code inside def strike() keeps Python's local scope, and floor 3's Stack Overflow Ogre (plates and Topple) and Heisenbug (Vanish).
 * Decision: Most tests use a five-card deck so the opening hand is the whole deck and plays never depend on shuffle order, and every number is the exact value from the card and bug rules. Version 1.5 (stage 5): the replay test runs against the two floor 3 card bugs too, and the Vanish tests check a print saved in strike() misses while damage that doesn't print still lands (Review Focus 5); Task 6 adds the new floor 3 cards to the non-print test. Version 1.6 (stage 5, Task 6): a Topple lands one hit a plate, so one shield point blocks one plate; the with block's cleanup runs however its body ends (a NameError, a fizzle, a shove or a raise) and in strike() too; fall and the hand comprehension land through a Vanish; Vanish misses every repeat of a print, clears after a raise and waits when a raise skips the turn that would arm it. Version 1.7 (stage 5, Task 7): the hand comprehension run with an empty hand logs a fizzle that says the sum of an empty list is 0, so the player reads why nothing hit. Version 1.8 (stage 5, Task 11): strike() reading its own x before setting it logs the nameError marked local, and its playback line calls it UnboundLocalError; the check that no NameError is logged matches any kind of one. Version 1.9 (stage 5, Task 12 fix round 1): the Heisenbug's tuned numbers, 16 HP and Attack 5.
 */
import { expect, test } from 'vitest'
import { BUGS } from '../../src/core/bugs.ts'
import type { BugDef } from '../../src/core/bugs.ts'
import { STRIKE_UID, fallDamage, makeCard } from '../../src/core/cards.ts'
import type { Card, CardId } from '../../src/core/cards.ts'
import { stageScript } from '../../src/arena/stageScript.ts'
import { endTurn, playCard, startFight, takeBack } from '../../src/core/fight.ts'
import { programToPython } from '../../src/core/program.ts'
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
  ['the Stack Overflow Ogre', BUGS.stackOverflowOgre],
  ['the Heisenbug', BUGS.heisenbug],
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

// Builds a card list from card ids and ready-made cards, giving a plain id the uid c and its place (c0, c1, ...).
function cards(items: (CardId | Card)[]): Card[] {
  return items.map((item, i) => (typeof item === 'string' ? makeCard(item, `c${i}`) : item))
}

// Starts a fight against any bug with the given cards and a full-HP player.
function fightWith(bug: BugDef, deckCards: Card[]): FightState {
  return startFight(bug, deckCards, { hp: 40, maxHp: 40 }, createRng('fight'))
}

// Ends the turn with a fixed seed, so every test turn is the same each run.
function end(state: FightState): FightState {
  return endTurn(state, createRng(`turn-${state.turn}`))
}

// Gives the player more Compute this turn, for a test that needs a program longer than 3 Compute allows.
function withCompute(state: FightState, compute: number): FightState {
  const s = structuredClone(state)
  s.player.compute = compute
  return s
}

// Counts how many times a card ran in a list of events.
function ranCount(events: readonly { kind: string; cardUid?: string }[], uid: string): number {
  return events.filter((e) => e.kind === 'ran' && e.cardUid === uid).length
}

// Builds a looping test bug with two different attacks, so laps, heals and the intent index all show.
function looper(): BugDef {
  return { id: 'dummy', hp: 30, looping: true, intents: [{ kind: 'attack', amount: 5 }, { kind: 'attack', amount: 7 }] } as unknown as BugDef
}

// Checks hits grows by one each turn and for h in hits runs its body once per item: 3 times on turn 3, 4 times upgraded.
test('forHitsRunsOncePerItem', () => {
  let s = fightWith(dummy(), cards(['forHits', 'print', 'print', 'print', 'print']))
  expect(s.hits).toBe(1)
  s = end(end(s))
  expect([s.turn, s.hits]).toEqual([3, 3])
  s = end(play(s, 'c0', 'c1'))
  expect(s.bug.hp).toBe(30 - 9)
  let up = fightWith(dummy(), cards([makeCard('forHits', 'c0', { upgraded: true }), 'print', 'print', 'print', 'print']))
  up = end(end(up))
  up = end(play(up, 'c0', 'c1'))
  expect(up.bug.hp).toBe(30 - 12)
  const first = end(play(fightWith(dummy(), cards(['forHits', 'print', 'print', 'print', 'print'])), 'c0', 'c1'))
  expect(first.bug.hp).toBe(27)
})

// Checks def strike() saves its body instead of running it, and from the next turn every program calls strike() first.
test('defStrikeRunsFirstFromNextTurn', () => {
  let s = end(play(fightWith(dummy(), cards(['defStrike', 'print', 'print', 'print', 'print'])), 'c0', 'c1'))
  expect(s.bug.hp).toBe(30)
  expect(s.effects.strike?.map((c) => c.id)).toEqual(['print'])
  const from = s.log.length
  s = end(play(s, 'c2'))
  const turn = s.log.slice(from)
  expect(turn[0]).toEqual({ kind: 'ran', cardUid: STRIKE_UID })
  expect(turn.findIndex((e) => e.kind === 'ran' && e.cardUid === 'c2')).toBeGreaterThan(1)
  expect(s.bug.hp).toBe(24)
  s = end(s)
  expect(s.bug.hp).toBe(21)
})

// Checks a second def replaces the first: the old strike() stops and the new body runs from the turn after.
test('newDefReplacesOld', () => {
  let s = end(play(fightWith(dummy(), cards(['defStrike', 'print', 'defStrike', 'assign', 'print'])), 'c0', 'c1'))
  s = end(play(s, 'c2', 'c3'))
  expect(s.bug.hp).toBe(27)
  expect(s.player.vars.x).toBeNull()
  expect(s.effects.strike?.map((c) => c.id)).toEqual(['assign'])
  s = end(s)
  expect(s.bug.hp).toBe(27)
  expect(s.player.vars.x).toBeNull()
})

// Checks x = 5 inside strike() makes a local x, as Python does: the x outside never changes, the card says why, and a later print outside stays print("hit").
test('strikeAssignStaysLocal', () => {
  let s = end(play(fightWith(dummy(), cards(['defStrike', 'assign', 'print', 'print', 'print'])), 'c0', 'c1'))
  expect(s.effects.strike?.map((c) => c.id)).toEqual(['assign'])
  const from = s.log.length
  s = end(s)
  expect(s.player.vars.x).toBeNull()
  expect(s.log.slice(from)).toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: 'strike:c1', reason: expect.stringContaining('stay inside it') }))
  const played = play(s, 'c2')
  expect(programToPython(played.program, { strike: played.effects.strike })).toBe('strike()\nprint("hit")')
  s = end(played)
  expect(s.bug.hp).toBe(27)
  expect(s.player.vars.x).toBeNull()
})

// Checks the Typo Termite's rename holds across turns when strike() assigns x: the local x = 5 inside strike() never brings the global x back.
test('strikeAssignKeepsTheTermitesRename', () => {
  let s = end(play(fightWith(BUGS.typoTermite, cards(['assign', 'defStrike', 'assign', 'print', 'print'])), 'c0', 'c1', 'c2'))
  expect(s.effects.strike?.map((c) => c.id)).toEqual(['assign'])
  expect(s.player.vars.x).toBeNull()
  s = end(s)
  expect(s.player.vars.x).toBeNull()
  s = end(s)
  expect(s.player.vars.x).toBeNull()
})

// Checks an if x over x = 5 inside strike() reads the local x before it is set, so Python's UnboundLocalError shows as a NameError and the body does not run.
test('strikeReadingXBeforeItsLocalAssignIsANameError', () => {
  const guard = makeCard('if', 'c1', { condition: { subject: 'x', op: 'is not None' } })
  let s = end(play(fightWith(dummy(), cards(['assign', guard, 'defStrike', 'assign', 'print'])), 'c0', 'c2', 'c1', 'c3'))
  expect(s.effects.strike?.map((c) => c.id)).toEqual(['if', 'assign'])
  expect(s.player.vars.x).toBe(5)
  const from = s.log.length
  s = end(s)
  const turn = s.log.slice(from)
  expect(turn).toContainEqual({ kind: 'nameError', local: true })
  expect(ranCount(turn, 'strike:c3')).toBe(0)
  expect(s.player.vars.x).toBe(5)
})

// Checks a local x read before strike() sets it is logged as the local kind of NameError, and its playback line calls it UnboundLocalError, as Python does, not print(x) doing nothing.
test('localXReadBeforeSetSaysUnboundLocalError', () => {
  const guard = makeCard('if', 'c1', { condition: { subject: 'x', op: 'is not None' } })
  let s = end(play(fightWith(dummy(), cards(['assign', guard, 'defStrike', 'assign', 'print'])), 'c0', 'c2', 'c1', 'c3'))
  const from = s.log.length
  s = end(s)
  const turn = s.log.slice(from)
  expect(turn.filter((e) => e.kind === 'nameError')).toEqual([{ kind: 'nameError', local: true }])
  const said = stageScript(turn, [], 'Test Bug', { reducedMotion: false }).find((step) => step.kind === 'nameError')!.say
  expect(said).toMatch(/^UnboundLocalError: /)
  expect(said).not.toContain('does nothing')
  expect(said).not.toMatch(/\u2014/)
})

// Checks a def strike() run inside strike() defines a local strike() and changes nothing: the saved strike() stays as it was.
test('nestedDefInsideStrikeChangesNothing', () => {
  const twoDefs = withCompute(fightWith(dummy(), cards(['defStrike', 'defStrike', 'print', 'print', 'print'])), 9)
  let s = end(play(twoDefs, 'c0', 'c1', 'c2'))
  expect(s.effects.strike?.map((c) => c.id)).toEqual(['defStrike', 'print'])
  const saved = s.effects.strike
  const from = s.log.length
  s = end(s)
  expect(s.effects.strike).toEqual(saved)
  expect(s.log.slice(from)).toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: 'strike:c1', reason: expect.stringContaining('stay inside it') }))
  expect(s.bug.hp).toBe(30)
})

// Checks an x = under a def inside strike() belongs to that inner def, so strike()'s own if x still reads the fight's x with no NameError.
test('nestedDefsAssignIsNotStrikesOwn', () => {
  const guard = makeCard('if', 'c2', { condition: { subject: 'x', op: 'is not None' } })
  const deep = withCompute(fightWith(dummy(), cards(['assign', 'defStrike', guard, 'defStrike', 'assign'])), 9)
  let s = end(play(deep, 'c0', 'c1', 'c2', 'c3', 'c4'))
  expect(s.effects.strike?.map((c) => c.id)).toEqual(['if', 'defStrike', 'assign'])
  const from = s.log.length
  s = end(s)
  const turn = s.log.slice(from)
  expect(turn).not.toContainEqual(expect.objectContaining({ kind: 'nameError' }))
  expect(turn).toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: 'strike:c3', reason: expect.stringContaining('stay inside it') }))
  expect(s.player.vars.x).toBe(5)
})

// Checks a def strike() played last, with nothing after it, saves an empty strike(), the way the panel's def strike(): pass reads in Python.
test('trailingDefSavesAnEmptyStrike', () => {
  let s = end(play(fightWith(dummy(), cards(['defStrike', 'print', 'print', 'print', 'print'])), 'c1', 'c0'))
  expect(programToPython([makeCard('print', 'c1'), makeCard('defStrike', 'c0')])).toBe('print("hit")\ndef strike():\n    pass')
  expect(s.bug.hp).toBe(27)
  expect(s.effects.strike).toEqual([])
  expect(s.log).not.toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: 'c0' }))
  const from = s.log.length
  s = end(s)
  expect(s.log.slice(from)[0]).toEqual({ kind: 'ran', cardUid: STRIKE_UID })
  expect(s.bug.hp).toBe(27)
})

// Checks a print saved inside def strike() after an earlier x = 5 is print(x) on the panel and reads x when strike() runs, the way Python reads a global when the body assigns no x of its own, with a NameError once x goes missing. A def's body is one card (or one chain of headers), so a print and an x = never share a body: a body that assigns x holds no print.
test('strikePrintAfterAssignReadsX', () => {
  const played = play(fightWith(dummy(), cards(['assign', 'defStrike', 'print', 'print', 'print'])), 'c0', 'c1', 'c2')
  expect(programToPython(played.program)).toBe('x = 5\ndef strike():\n    print(x)')
  let s = end(played)
  expect(s.bug.hp).toBe(30)
  expect(s.player.vars.x).toBe(5)
  s = end(s)
  expect(s.bug.hp).toBe(25)
  let termite = end(play(fightWith(BUGS.typoTermite, cards(['assign', 'defStrike', 'print', 'print', 'print'])), 'c0', 'c1', 'c2'))
  expect(termite.player.vars.x).toBeNull()
  const from = termite.log.length
  termite = end(termite)
  expect(termite.log.slice(from)).toContainEqual({ kind: 'nameError' })
  expect(termite.bug.hp).toBe(18)
})

// Checks the strike() line is not a card: the Beetle's null pointer still stops the first played card, and the Imp's shove still lands on the first played header.
test('strikeLineIsNotTheFirstCard', () => {
  let beetle = end(play(fightWith(BUGS.nullPointerBeetle, cards(['defStrike', 'print', 'print', 'print', 'print'])), 'c0', 'c1'))
  beetle = end(beetle)
  expect(beetle.effects.nullPoint).toBe(true)
  const hpBefore = beetle.bug.hp
  const from = beetle.log.length
  beetle = end(play(beetle, 'c2'))
  const turn = beetle.log.slice(from)
  expect(turn).toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: 'c2', reason: expect.stringContaining('null pointer') }))
  expect(beetle.bug.hp).toBe(hpBefore - 3)

  const strikeDef = makeCard('defStrike', 'c0', { upgraded: true })
  let imp = end(play(fightWith(BUGS.indentationImp, cards([strikeDef, 'tryExcept', 'print', 'for', 'print'])), 'c0', 'c1', 'c2'))
  expect(imp.effects.shove).toBe(true)
  expect(imp.effects.strike?.map((c) => c.id)).toEqual(['tryExcept', 'print'])
  const impFrom = imp.log.length
  imp = end(play(imp, 'c3', 'c4'))
  const impTurn = imp.log.slice(impFrom)
  expect(impTurn).toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: 'c3', reason: expect.stringContaining('Indentation Imp') }))
  expect(ranCount(impTurn, 'c4')).toBe(1)
  expect(imp.bug.hp).toBe(20 - 3 - 3)
  expect(impTurn).toContainEqual({ kind: 'blocked' })
})

// Checks a shoved def strike() saves an empty strike() (spec call 12) and its body runs once now, outside.
test('shovedDefSavesAnEmptyStrike', () => {
  let s = end(fightWith(BUGS.indentationImp, cards(['defStrike', 'print', 'print', 'print', 'print'])))
  expect(s.effects.shove).toBe(true)
  s = end(play(s, 'c0', 'c1'))
  expect(s.effects.strike).toEqual([])
  expect(s.bug.hp).toBe(17)
  const from = s.log.length
  s = end(s)
  expect(s.log.slice(from)[0]).toEqual({ kind: 'ran', cardUid: STRIKE_UID })
  expect(s.bug.hp).toBe(17)
})

// Checks raise KeyboardInterrupt stops the program: later cards log unreached, and a loop stops in the middle of its first pass.
test('raiseStopsTheRestOfTheProgram', () => {
  const s = end(play(fightWith(dummy(), cards(['print', 'raiseInterrupt', 'print', 'print', 'print'])), 'c0', 'c1', 'c2'))
  expect(s.bug.hp).toBe(27)
  expect(s.log).toContainEqual({ kind: 'unreached', cardUid: 'c2' })
  expect(ranCount(s.log, 'c2')).toBe(0)

  const loop = end(play(withCompute(fightWith(dummy(), cards(['for', 'tryExcept', 'raiseInterrupt', 'print', 'print'])), 9), 'c0', 'c1', 'c2', 'c3'))
  expect(ranCount(loop.log, 'c1')).toBe(1)
  expect(ranCount(loop.log, 'c2')).toBe(1)
  expect(loop.player.shield).toBe(1)
  expect(loop.log.filter((e) => e.kind === 'unreached')).toEqual([{ kind: 'unreached', cardUid: 'c3' }])
  expect(loop.bug.hp).toBe(30)
})

// Checks an interrupted bug skips its next turn whole: no attack, no lap, no heal, and its intent index stays where it was.
test('interruptSkipsTheBugsNextTurn', () => {
  const s = end(play(fightWith(looper(), cards(['print', 'raiseInterrupt', 'print', 'print', 'print'])), 'c0', 'c1'))
  expect(s.bug.hp).toBe(27)
  expect(s.player.hp).toBe(40)
  expect(s.bug.laps).toBe(0)
  expect(s.bug.intentIndex).toBe(0)
  expect(s.log).toContainEqual({ kind: 'interrupted' })
  expect(s.log.some((e) => e.kind === 'bugTurn')).toBe(false)
  expect(s.effects.interrupt).toBe('justSkipped')
})

// Checks a raise on the turn right after a skip still stops the program but does not skip the bug again; the turn after that it can.
test('interruptNeverSkipsTwoTurnsInARow', () => {
  let s = end(play(fightWith(dummy(), cards(['raiseInterrupt', 'print', 'print', 'print', 'print'])), 'c0'))
  expect(s.player.hp).toBe(40)
  const from = s.log.length
  s = end(play(s, 'c0', 'c1'))
  const turn = s.log.slice(from)
  expect(turn).toContainEqual({ kind: 'unreached', cardUid: 'c1' })
  expect(turn).not.toContainEqual({ kind: 'interrupted' })
  expect(s.player.hp).toBe(35)
  expect(s.effects.interrupt).toBeNull()
  s = end(play(s, 'c0'))
  expect(s.player.hp).toBe(35)
  expect(s.effects.interrupt).toBe('justSkipped')
})

// Checks a strike() holding raise stops every program at its first line, so played cards never run, and the bug skips every other turn.
test('strikeHoldingRaiseStopsEveryProgram', () => {
  let s = end(play(fightWith(dummy(), cards(['defStrike', 'raiseInterrupt', 'print', 'print', 'print'])), 'c0', 'c1'))
  expect(s.player.hp).toBe(35)
  for (const [skipped, hpAfter] of [[true, 35], [false, 30], [true, 30]] as const) {
    const from = s.log.length
    s = end(play(s, 'c2'))
    const turn = s.log.slice(from)
    expect(turn[0]).toEqual({ kind: 'ran', cardUid: STRIKE_UID })
    expect(turn).toContainEqual({ kind: 'unreached', cardUid: 'c2' })
    expect(ranCount(turn, 'c2')).toBe(0)
    expect(turn.some((e) => e.kind === 'interrupted')).toBe(skipped)
    expect(s.bug.hp).toBe(30)
    expect(s.player.hp).toBe(hpAfter)
  }
})

/** The fixed words a print says when the Heisenbug's Vanish makes it miss. */
const VANISH_REASON = 'The Heisenbug vanished when you looked at it with print.'

// Checks the Ogre stacks a plate on each of its first two turns and then topples them as one hit of 4 a plate, 8 in all, leaving the pile empty.
test('ogreStacksTwiceThenTopples', () => {
  let s = fightWith(BUGS.stackOverflowOgre, cards(['print', 'print', 'print', 'print', 'print']))
  expect(s.player.plates).toBe(0)
  s = end(s)
  expect(s.player.plates).toBe(1)
  expect(s.log).toContainEqual({ kind: 'plate', plates: 1 })
  s = end(s)
  expect(s.player.plates).toBe(2)
  expect(s.log).toContainEqual({ kind: 'plate', plates: 2 })
  expect(s.player.hp).toBe(40)
  const from = s.log.length
  s = end(s)
  const turn = s.log.slice(from)
  expect(turn).toContainEqual({ kind: 'topple', plates: 2, perPlate: 4 })
  expect(turn.filter((e) => e.kind === 'damage' && e.target === 'player')).toEqual([
    { kind: 'damage', target: 'player', amount: 4 },
    { kind: 'damage', target: 'player', amount: 4 },
  ])
  expect(s.player.hp).toBe(32)
  expect(s.player.plates).toBe(0)
})

// Checks a Topple with no plates on the player does nothing: no damage, no shield used, and the pile stays at 0.
test('toppleWithNoPlatesDoesNothing', () => {
  const toppler = { ...BUGS.stackOverflowOgre, intents: [{ kind: 'topple', perPlate: 4 }] } as BugDef
  const s = end(play(fightWith(toppler, cards(['tryExcept', 'print', 'print', 'print', 'print'])), 'c0', 'c1'))
  expect(s.player.hp).toBe(40)
  expect(s.player.shield).toBe(1)
  expect(s.player.plates).toBe(0)
  expect(s.log.some((e) => e.kind === 'damage' && e.target === 'player')).toBe(false)
  expect(s.log.some((e) => e.kind === 'blocked')).toBe(false)
})

// Checks one shield point blocks one plate, not the whole Topple: a try block catches the first plate's hit, the second lands, and the whole pile still falls.
test('toppleBlockedByShieldStillClearsPlates', () => {
  let s = end(end(fightWith(BUGS.stackOverflowOgre, cards(['tryExcept', 'print', 'print', 'print', 'print']))))
  expect(s.player.plates).toBe(2)
  const tryUid = s.hand.find((c) => c.id === 'tryExcept')!.uid
  const printUid = s.hand.find((c) => c.id === 'print')!.uid
  const from = s.log.length
  s = end(play(s, tryUid, printUid))
  const fell = s.log.slice(s.log.findIndex((e, i) => i >= from && e.kind === 'topple'))
  expect(fell.slice(0, 3)).toEqual([{ kind: 'topple', plates: 2, perPlate: 4 }, { kind: 'blocked' }, { kind: 'damage', target: 'player', amount: 4 }])
  expect(s.player.hp).toBe(36)
  expect(s.player.shield).toBe(0)
  expect(s.player.plates).toBe(0)
})

// Checks a Topple stops hitting once the player falls, with the pile already cleared before the first hit.
test('toppleStopsWhenThePlayerFalls', () => {
  const toppler = { ...BUGS.stackOverflowOgre, intents: [{ kind: 'topple', perPlate: 4 }] } as BugDef
  const s = withPlates(startFight(toppler, cards(['print', 'print', 'print', 'print', 'print']), { hp: 5, maxHp: 40 }, createRng('fight')), 3)
  const after = end(s)
  expect(after.status).toBe('lost')
  expect(after.player.plates).toBe(0)
  expect(after.log.filter((e) => e.kind === 'damage' && e.target === 'player')).toHaveLength(2)
})

// Checks Vanish makes every print in the next program miss with the fixed reason and deal nothing, print(x) included, and that the program after hits again.
test('vanishMakesPrintsMiss', () => {
  let s = end(fightWith(BUGS.heisenbug, cards(['assign', 'print', 'print', 'print', 'print'])))
  expect(s.effects.vanish).toBe(true)
  const from = s.log.length
  s = end(play(s, 'c0', 'c1', 'c2'))
  const turn = s.log.slice(from)
  expect(turn).toContainEqual({ kind: 'missed', cardUid: 'c1', reason: VANISH_REASON })
  expect(turn).toContainEqual({ kind: 'missed', cardUid: 'c2', reason: VANISH_REASON })
  expect(turn.some((e) => e.kind === 'damage' && e.target === 'bug')).toBe(false)
  expect(s.bug.hp).toBe(16)
  expect(s.effects.vanish).toBe(false)
  expect(s.player.hp).toBe(35)
  const next = s.log.length
  const printUid = s.hand.find((c) => c.id === 'print')!.uid
  s = end(play(s, printUid))
  expect(s.log.slice(next).some((e) => e.kind === 'missed')).toBe(false)
  expect(s.bug.hp).toBe(13)
})

// Checks a saved print(x) with x gone is still the NameError it always was under Vanish, not a miss, since Python stops at the missing name before anything prints.
test('vanishLeavesANameErrorAsItIs', () => {
  const renameThenVanish = { ...BUGS.heisenbug, intents: [{ kind: 'rename' }, { kind: 'vanish' }] } as BugDef
  let s = end(play(fightWith(renameThenVanish, cards(['assign', 'defStrike', 'print', 'print', 'print'])), 'c0', 'c1', 'c2'))
  expect(s.player.vars.x).toBe(null)
  s = end(s)
  expect(s.effects.vanish).toBe(true)
  const from = s.log.length
  s = end(s)
  const turn = s.log.slice(from)
  expect(turn).toContainEqual({ kind: 'nameError' })
  expect(turn.some((e) => e.kind === 'missed')).toBe(false)
})

// Checks a print saved by def strike() still misses under Vanish when strike() runs at the top of the next program, and the panel writes that program as Python would (Review Focus 5).
test('vanishMissesASavedPrintInStrike', () => {
  let s = end(play(fightWith(BUGS.heisenbug, cards(['defStrike', 'print', 'print', 'print', 'print'])), 'c0', 'c1'))
  expect(s.effects.strike?.map((c) => c.uid)).toEqual(['strike:c1'])
  expect(s.effects.vanish).toBe(true)
  const printUid = s.hand.find((c) => c.id === 'print')!.uid
  const played = play(s, printUid)
  expect(programToPython(played.program, { strike: played.effects.strike })).toBe('strike()\nprint("hit")')
  const from = s.log.length
  s = end(played)
  const turn = s.log.slice(from)
  expect(turn[0]).toEqual({ kind: 'ran', cardUid: STRIKE_UID })
  expect(turn).toContainEqual({ kind: 'missed', cardUid: 'strike:c1', reason: VANISH_REASON })
  expect(turn).toContainEqual({ kind: 'missed', cardUid: printUid, reason: VANISH_REASON })
  expect(s.bug.hp).toBe(16)
})

// Checks Vanish only stops prints: a squash, fall inside a with block and the hand comprehension all land, and the panel writes that program as Python would (Review Focus 5).
test('vanishDoesNotStopNonPrintDamage', () => {
  let s = end(fightWith(BUGS.heisenbug, cards(['squash', 'print', 'print', 'print', 'print'])))
  expect(s.effects.vanish).toBe(true)
  const from = s.log.length
  s = end(play(s, 'c0', 'c1'))
  const turn = s.log.slice(from)
  expect(turn).toContainEqual({ kind: 'damage', target: 'bug', amount: 1 })
  expect(turn).toContainEqual({ kind: 'missed', cardUid: 'c1', reason: VANISH_REASON })
  expect(s.bug.hp).toBe(15)

  let floor3 = end(fightWith(BUGS.heisenbug, cards(['withOpen', 'fall', 'sumHand', 'print', 'print'])))
  expect(floor3.effects.vanish).toBe(true)
  const played = play(withCompute(floor3, 9), 'c0', 'c1', 'c2', 'c3')
  expect(programToPython(played.program)).toBe('with open("plates") as f:\n    bug.hp -= fall(3)\nbug.hp -= sum([2 for c in hand])\nprint("hit")')
  const at = floor3.log.length
  floor3 = end(played)
  const lands = floor3.log.slice(at)
  expect(lands).toContainEqual({ kind: 'damage', target: 'bug', amount: 6 })
  expect(lands).toContainEqual({ kind: 'damage', target: 'bug', amount: 2 })
  expect(lands).toContainEqual({ kind: 'missed', cardUid: 'c3', reason: VANISH_REASON })
  expect(floor3.bug.hp).toBe(8)
})

// Checks Vanish makes a print miss on every pass of a loop, for both for and for h in hits, and deals nothing.
test('vanishMissesEveryRepeatOfAPrint', () => {
  let s = end(fightWith(BUGS.heisenbug, cards(['for', 'print', 'forHits', 'print', 'print'])))
  let from = s.log.length
  s = end(play(s, 'c0', 'c1'))
  expect(s.log.slice(from).filter((e) => e.kind === 'missed' && e.cardUid === 'c1')).toHaveLength(3)
  expect(s.bug.hp).toBe(16)
  s = end(s)
  expect(s.effects.vanish).toBe(true)
  expect(s.hits).toBe(4)
  from = s.log.length
  s = end(play(s, 'c2', 'c3'))
  expect(s.log.slice(from).filter((e) => e.kind === 'missed' && e.cardUid === 'c3')).toHaveLength(4)
  expect(s.log.slice(from).some((e) => e.kind === 'damage' && e.target === 'bug')).toBe(false)
  expect(s.bug.hp).toBe(16)
})

// Checks a raise that stops the vanished program still uses the Vanish up, so the program after it hits again.
test('raiseStillClearsVanish', () => {
  let s = end(fightWith(BUGS.heisenbug, cards(['raiseInterrupt', 'print', 'print', 'print', 'print'])))
  expect(s.effects.vanish).toBe(true)
  s = end(play(s, 'c0', 'c1'))
  expect(s.log).toContainEqual({ kind: 'unreached', cardUid: 'c1' })
  expect(s.effects.vanish).toBe(false)
  s = end(play(s, 'c2'))
  expect(s.bug.hp).toBe(13)
})

// Checks a raise on the turn the Heisenbug would Vanish skips that move, so the next program still hits and the Vanish arms a turn later.
test('raiseDelaysTheVanishArm', () => {
  let s = end(play(fightWith(BUGS.heisenbug, cards(['raiseInterrupt', 'print', 'print', 'print', 'print'])), 'c0'))
  expect(s.log).toContainEqual({ kind: 'interrupted' })
  expect(s.effects.vanish).toBe(false)
  const from = s.log.length
  s = end(play(s, 'c1'))
  expect(s.log.slice(from).some((e) => e.kind === 'missed')).toBe(false)
  expect(s.bug.hp).toBe(13)
  expect(s.effects.vanish).toBe(true)
})

// Puts plates on the player, as Stack turns would have.
function withPlates(state: FightState, plates: number): FightState {
  const s = structuredClone(state)
  s.player.plates = plates
  return s
}

// Checks a with block clears every plate when its body ends, and says how many it cleared.
test('withClearsPlatesWhenItsBlockEnds', () => {
  const s = end(play(withPlates(fightWith(dummy(), cards(['withOpen', 'print', 'print', 'print', 'print'])), 2), 'c0', 'c1'))
  expect(s.player.plates).toBe(0)
  expect(s.bug.hp).toBe(27)
  const ran = s.log.findIndex((e) => e.kind === 'damage' && e.target === 'bug')
  const closed = s.log.findIndex((e) => e.kind === 'closed')
  expect(s.log[closed]).toEqual({ kind: 'closed', cardUid: 'c0', plates: 2, shield: 0 })
  expect(closed).toBeGreaterThan(ran)
})

// Checks the with block's cleanup runs whatever its body did: a NameError in a saved strike(), a body that fizzles, a raise that stops the program, and a shove that empties it.
test('withClearsPlatesEvenWhenTheBodyFails', () => {
  const renameStackTopple = { ...BUGS.stackOverflowOgre, intents: [{ kind: 'rename' }, { kind: 'stack' }, { kind: 'topple', perPlate: 4 }] } as BugDef
  let named = end(play(withCompute(fightWith(renameStackTopple, cards(['assign', 'defStrike', 'withOpen', 'print', 'print'])), 9), 'c0', 'c1', 'c2', 'c3'))
  expect(programToPython([makeCard('assign', 'a'), makeCard('defStrike', 'b'), makeCard('withOpen', 'c'), makeCard('print', 'd')]))
    .toBe('x = 5\ndef strike():\n    with open("plates") as f:\n        print(x)')
  expect(named.player.vars.x).toBeNull()
  named = end(named)
  expect(named.player.plates).toBe(1)
  const from = named.log.length
  named = end(named)
  const turn = named.log.slice(from)
  expect(turn).toContainEqual({ kind: 'nameError' })
  expect(turn).toContainEqual({ kind: 'closed', cardUid: 'strike:c2', plates: 1, shield: 0 })
  expect(named.player.plates).toBe(0)
  expect(named.player.hp).toBe(40)

  const fizzled = end(play(withPlates(fightWith(dummy(), cards(['withOpen', 'for', 'print', 'print', 'print'])), 2), 'c0', 'c1'))
  expect(fizzled.log).toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: 'c1' }))
  expect(fizzled.player.plates).toBe(0)

  const raised = end(play(withPlates(fightWith(dummy(), cards(['withOpen', 'raiseInterrupt', 'print', 'print', 'print'])), 2), 'c0', 'c1', 'c2'))
  expect(raised.log).toContainEqual({ kind: 'unreached', cardUid: 'c2' })
  expect(raised.log).toContainEqual({ kind: 'closed', cardUid: 'c0', plates: 2, shield: 0 })
  expect(raised.player.plates).toBe(0)
  expect(raised.bug.hp).toBe(30)

  let shoved = end(fightWith(BUGS.indentationImp, cards(['withOpen', 'print', 'print', 'print', 'print'])))
  expect(shoved.effects.shove).toBe(true)
  shoved = end(play(withPlates(shoved, 2), 'c0', 'c1'))
  expect(shoved.player.plates).toBe(0)
  expect(shoved.bug.hp).toBe(17)

  const alone = end(play(withPlates(fightWith(dummy(), cards(['withOpen', 'print', 'print', 'print', 'print'])), 1), 'c1', 'c0'))
  expect(programToPython([makeCard('print', 'a'), makeCard('withOpen', 'b')])).toBe('print("hit")\nwith open("plates") as f:\n    pass')
  expect(alone.player.plates).toBe(0)
  expect(alone.log).not.toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: 'c0' }))
})

// Checks an upgraded with block also gives 2 shield when it ends, after its body ran.
test('upgradedWithShields2', () => {
  const up = makeCard('withOpen', 'c0', { upgraded: true })
  const s = end(play(withPlates(fightWith(dummy(), cards([up, 'print', 'print', 'print', 'print'])), 1), 'c0', 'c1'))
  expect(s.log).toContainEqual({ kind: 'closed', cardUid: 'c0', plates: 1, shield: 2 })
  expect(s.log).toContainEqual({ kind: 'blocked' })
  expect(s.player.hp).toBe(40)
  expect(s.player.shield).toBe(1)
  expect(s.player.plates).toBe(0)
})

// Checks fall(3) deals 3 + 2 + 1 = 6 and the upgraded fall(4) deals 10.
test('fallDealsSixAndTenUpgraded', () => {
  expect([0, 1, 3, 4].map(fallDamage)).toEqual([0, 1, 6, 10])
  const s = end(play(fightWith(dummy(), cards(['fall', 'print', 'print', 'print', 'print'])), 'c0'))
  expect(s.log).toContainEqual({ kind: 'damage', target: 'bug', amount: 6 })
  expect(s.bug.hp).toBe(24)
  const up = end(play(fightWith(dummy(), cards([makeCard('fall', 'c0', { upgraded: true }), 'print', 'print', 'print', 'print'])), 'c0'))
  expect(up.bug.hp).toBe(20)
})

// Checks the hand comprehension deals 2 for each card still in hand when it runs (3 left gives 6), 3 a card upgraded, and nothing from an empty hand, which says why: the sum of an empty list is 0.
test('sumHandCountsCardsLeftInHand', () => {
  const s = end(play(fightWith(dummy(), cards(['sumHand', 'print', 'print', 'print', 'print'])), 'c0', 'c1'))
  expect(s.log).toContainEqual({ kind: 'damage', target: 'bug', amount: 6 })
  expect(s.bug.hp).toBe(30 - 6 - 3)
  const up = end(play(fightWith(dummy(), cards([makeCard('sumHand', 'c0', { upgraded: true }), 'print', 'print', 'print', 'print'])), 'c0', 'c1'))
  expect(up.bug.hp).toBe(30 - 9 - 3)
  const looped = end(play(withCompute(fightWith(dummy(), cards(['for', 'sumHand', 'print', 'print', 'print'])), 9), 'c0', 'c1'))
  expect(looped.bug.hp).toBe(30 - 3 * 6)
  const empty = end(play(withCompute(fightWith(dummy(), cards(['print', 'print', 'print', 'print', 'sumHand'])), 9), 'c0', 'c1', 'c2', 'c3', 'c4'))
  expect(empty.bug.hp).toBe(30 - 12)
  expect(empty.log.filter((e) => e.kind === 'damage' && e.target === 'bug')).toHaveLength(4)
  expect(empty.log).toContainEqual({ kind: 'fizzle', cardUid: 'c4', reason: 'Your hand was empty when this ran. The sum of an empty list is 0, so nothing hit.' })
  expect(s.log.some((e) => e.kind === 'fizzle')).toBe(false)
})
