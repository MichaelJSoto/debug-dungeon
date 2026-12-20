/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.7
 * Intent: Checks that a turn's fight log becomes the right playback steps for the arena and the screen reader, including the rats' gnaw, a raise that stops the program, and floor 3's plates, Topple and Vanish misses.
 * Decision: Each test runs a real program through the fight engine where it can, so the steps follow the events the game actually logs. Version 1.4 (stage 5): the Vanish test plays a real Heisenbug fight, so the missed line it names is the one the program panel shows. Version 1.5 (stage 5, Task 6): a Topple says how many plates fall and how much each one hits for, since each plate is its own hit that a shield can catch; a block says shield, since a with block's upgrade shields too; and a with block's end says what it cleared, played through a real fight. Version 1.6 (stage 5, Task 7): a print that misses under Vanish over and over in a loop reads the reason once, folded into one step that counts the misses, and a later print that misses on its own line only says it missed too. Version 1.7 (stage 5, Task 11): a print that misses twice under Vanish says both times.
 */
import { expect, test } from 'vitest'
import { stageScript } from '../../src/arena/stageScript.ts'
import { BUGS } from '../../src/core/bugs.ts'
import { makeCard } from '../../src/core/cards.ts'
import type { Card, CardId } from '../../src/core/cards.ts'
import { endTurn, playCard, startFight } from '../../src/core/fight.ts'
import type { FightEvent, FightState } from '../../src/core/fight.ts'
import { programLines } from '../../src/core/program.ts'
import { createRng } from '../../src/core/rng.ts'

const MOTH = BUGS.infiniteLoopMoth

// Starts a fight with a deck made from the card ids (uids c0, c1, ...) and plays every card in order, then ends the turn.
function runTurn(ids: CardId[], bug = MOTH): { events: FightEvent[]; program: Card[] } {
  const deck = ids.map((id, i) => makeCard(id, `c${i}`))
  let state: FightState = startFight(bug, deck, { hp: 40, maxHp: 40 }, createRng('stage'))
  for (const card of deck) {
    const result = playCard(state, card.uid)
    if (!result.ok) throw new Error(result.reason)
    state = result.state
  }
  const program = [...state.program]
  return { events: endTurn(state, createRng('stage-end')).log, program }
}

// Checks a for loop over print lights the for line once, then lights and hits on the print line three times.
test('for + print against the moth gives one highlight of the for line then three highlight and hitBug pairs on the print line', () => {
  const { events, program } = runTurn(['for', 'print'])
  const steps = stageScript(events, programLines(program), MOTH.name, { reducedMotion: false })
  const playerPart = steps.slice(0, steps.findIndex((s) => s.kind === 'bugTurn'))
  expect(playerPart.map((s) => [s.kind, 'line' in s ? s.line : 'amount' in s ? s.amount : null])).toEqual([
    ['highlight', 0],
    ['highlight', 1],
    ['hitBug', 3],
    ['highlight', 1],
    ['hitBug', 3],
    ['highlight', 1],
    ['hitBug', 3],
  ])
  expect(playerPart[2].say).toBe('print("hit") hits the Infinite Loop Moth for 3.')
})

// Checks a null pointer fizzle keeps the line it fizzled on and the engine's reason.
test('a nullPoint fizzle gives a fizzle step with the line and the reason', () => {
  const print = makeCard('print', 'p1')
  const events: FightEvent[] = [{ kind: 'fizzle', cardUid: 'p1', reason: 'The null pointer made this card do nothing.' }]
  const [step] = stageScript(events, programLines([print]), BUGS.nullPointerBeetle.name, { reducedMotion: false })
  expect(step).toMatchObject({ kind: 'fizzle', line: 0, reason: 'The null pointer made this card do nothing.' })
  expect(step.say).toBe('The null pointer made this card do nothing.')
})

// Checks the bug's turn and its attack come after every step of the program.
test("bugTurn and its hitPlayer come after the program's steps", () => {
  const { events, program } = runTurn(['print'], BUGS.syntaxSlug)
  const kinds = stageScript(events, programLines(program), BUGS.syntaxSlug.name, { reducedMotion: false }).map((s) => s.kind)
  expect(kinds).toEqual(['highlight', 'hitBug', 'bugTurn', 'hitPlayer'])
})

// Checks the first 12 steps take 200 ms each and every later one 80 ms, with the same timing under reduced motion.
test('steps after the 12th take 80 ms', () => {
  const events: FightEvent[] = Array.from({ length: 20 }, () => ({ kind: 'damage', target: 'bug', amount: 1 }) as const)
  for (const reducedMotion of [false, true]) {
    const ms = stageScript(events, [], 'Syntax Slug', { reducedMotion }).map((s) => s.ms)
    expect(ms.slice(0, 12)).toEqual(Array(12).fill(200))
    expect(ms.slice(12)).toEqual(Array(8).fill(80))
  }
})

// Checks every kind of step has a sentence, and none of them uses an em dash.
test('each step has a say sentence with no em dash', () => {
  const card = makeCard('print', 'p1')
  const events: FightEvent[] = [
    { kind: 'ran', cardUid: 'p1' },
    { kind: 'damage', target: 'bug', amount: 3 },
    { kind: 'heal', target: 'bug', amount: 2 },
    { kind: 'blocked' },
    { kind: 'fizzle', cardUid: 'p1', reason: 'It did nothing.' },
    { kind: 'loopBroken' },
    { kind: 'nameError' },
    { kind: 'squashed' },
    { kind: 'bugTurn' },
    { kind: 'damage', target: 'player', amount: 4 },
  ]
  const steps = stageScript(events, programLines([card]), 'Typo Termite', { reducedMotion: false })
  expect(steps).toHaveLength(events.length)
  for (const step of steps) {
    expect(step.say.length).toBeGreaterThan(0)
    expect(step.say).not.toContain('\u2014')
    expect(step.say).toMatch(/[.!]$/)
  }
})

// Checks a NameError points at the print line that raised it.
test('a NameError step points at the line that was running', () => {
  const assign = makeCard('assign', 'a1')
  const print = makeCard('print', 'p1')
  const events: FightEvent[] = [{ kind: 'ran', cardUid: 'a1' }, { kind: 'ran', cardUid: 'p1' }, { kind: 'nameError' }]
  const steps = stageScript(events, programLines([assign, print]), 'Typo Termite', { reducedMotion: false })
  expect(steps[2]).toMatchObject({ kind: 'nameError', line: 1 })
})

// Checks an empty log plays nothing.
test('an empty log gives no steps', () => {
  expect(stageScript([], [], 'Syntax Slug', { reducedMotion: true })).toEqual([])
})

// Checks the rats' gnaw becomes its own step that says how much shield it took, or that there was none.
test('a gnaw step says how much shield the rats took', () => {
  const rats = BUGS.raceConditionRats.name
  const [took, none] = stageScript([{ kind: 'gnaw', removed: 2 }, { kind: 'gnaw', removed: 0 }], [], rats, { reducedMotion: false })
  expect([took.kind, 'removed' in took && took.removed]).toEqual(['gnaw', 2])
  expect(took.say).toBe('Gnaw: the Race Condition Rats chew through 2 shield.')
  expect(none.say).toBe('Gnaw: you had no shield left to chew.')
})

// Checks a raise plays back as one step for every card it kept from running, naming their lines, then the bug's skipped turn instead of its move.
test('a raise gives one unreached step for the rest of the program and an interrupted step', () => {
  const { events, program } = runTurn(['raiseInterrupt', 'print', 'print'])
  const lines = programLines(program, { unreached: ['c1', 'c2'] })
  const steps = stageScript(events, lines, MOTH.name, { reducedMotion: false })
  const unreached = steps.filter((s) => s.kind === 'unreached')
  expect(unreached).toEqual([expect.objectContaining({ kind: 'unreached', lines: [1, 2] })])
  expect(unreached[0].say).toContain('raise KeyboardInterrupt')
  expect(steps.at(-1)).toMatchObject({ kind: 'interrupted', say: `Interrupted: the ${MOTH.name} skips this move.` })
  expect(steps.some((s) => s.kind === 'bugTurn')).toBe(false)
})

// Checks the Ogre's plate and Topple steps say the pile and each plate's hit in words, a block says shield, and a Topple with no plates says it came to nothing.
test('plate and topple steps say the pile in words', () => {
  const ogre = BUGS.stackOverflowOgre.name
  const [one, two, fell, blocked, hit, single, none] = stageScript(
    [
      { kind: 'plate', plates: 1 },
      { kind: 'plate', plates: 2 },
      { kind: 'topple', plates: 2, perPlate: 4 },
      { kind: 'blocked' },
      { kind: 'damage', target: 'player', amount: 4 },
      { kind: 'topple', plates: 1, perPlate: 4 },
      { kind: 'topple', plates: 0, perPlate: 4 },
    ],
    [],
    ogre,
    { reducedMotion: false },
  )
  expect(one).toMatchObject({ kind: 'plate', plates: 1, say: 'The Stack Overflow Ogre stacks a plate on you. You carry 1 plate.' })
  expect(two.say).toBe('The Stack Overflow Ogre stacks a plate on you. You carry 2 plates.')
  expect(fell).toMatchObject({ kind: 'topple', plates: 2, perPlate: 4, say: 'Your 2 plates topple, and each one hits for 4.' })
  expect(blocked.say).toBe('Your shield catches the hit.')
  expect(hit.say).toBe(`The ${ogre} hits you for 4.`)
  expect(single.say).toBe('Your 1 plate topples and hits for 4.')
  expect(none.say).toBe('Topple: you carry no plates, so nothing falls.')
})

// Checks a with block's end lights the with line and says what it cleared and any shield, or that there was nothing to clear, in a real fight.
test('a with block ending says what it cleared', () => {
  const deck = [makeCard('withOpen', 'c0', { upgraded: true }), makeCard('print', 'c1'), makeCard('withOpen', 'c2'), makeCard('print', 'c3'), makeCard('print', 'c4')]
  let state: FightState = startFight(BUGS.stackOverflowOgre, deck, { hp: 40, maxHp: 40 }, createRng('stage'))
  state = { ...state, player: { ...state.player, plates: 2, compute: 9 } }
  for (const uid of ['c0', 'c1', 'c2']) {
    const result = playCard(state, uid)
    if (!result.ok) throw new Error(result.reason)
    state = result.state
  }
  const lines = programLines(state.program)
  const steps = stageScript(endTurn(state, createRng('stage-end')).log, lines, BUGS.stackOverflowOgre.name, { reducedMotion: false })
  const closed = steps.filter((s) => s.kind === 'closed')
  expect(closed).toHaveLength(2)
  expect(closed[0]).toMatchObject({ line: 0, plates: 2, shield: 2, say: 'The with block ends and clears your 2 plates. It blocks the next 2 hits.' })
  expect(closed[1]).toMatchObject({ line: 2, plates: 0, shield: 0, say: 'The with block ends. You carried no plates, so there was nothing to clear.' })
  const one = stageScript([{ kind: 'closed', cardUid: 'x', plates: 1, shield: 0 }], [], 'bug', { reducedMotion: false })[0]
  expect(one).toMatchObject({ line: null, say: 'The with block ends and clears your 1 plate.' })
})

// Checks a print that misses under Vanish lights its own line and says the fixed reason, so the panel and the live region tell the same story (Review Focus 5).
test('a Vanish miss names its line and says why', () => {
  const deck = ['print', 'print', 'print', 'print', 'print'].map((id, i) => makeCard(id as CardId, `c${i}`))
  let state: FightState = endTurn(startFight(BUGS.heisenbug, deck, { hp: 40, maxHp: 40 }, createRng('stage')), createRng('stage-1'))
  const played = playCard(state, state.hand[0].uid)
  if (!played.ok) throw new Error(played.reason)
  state = played.state
  const lines = programLines(state.program)
  const events = endTurn(state, createRng('stage-2')).log.slice(state.log.length)
  const steps = stageScript(events, lines, BUGS.heisenbug.name, { reducedMotion: false })
  const missed = steps.find((s) => s.kind === 'missed')
  expect(missed).toMatchObject({ kind: 'missed', line: 0, say: 'The Heisenbug vanished when you looked at it with print.' })
  expect(steps.some((s) => s.kind === 'hitBug')).toBe(false)
})

// Plays the given cards in order on the Heisenbug's Vanish turn and returns the playback steps of that program's turn.
function vanishTurn(ids: CardId[], hits = 1): ReturnType<typeof stageScript> {
  const deck = [...ids, 'print', 'print', 'print', 'print', 'print'].slice(0, 5).map((id, i) => makeCard(id as CardId, `c${i}`))
  let state: FightState = endTurn(startFight(BUGS.heisenbug, deck, { hp: 40, maxHp: 40 }, createRng('stage')), createRng('stage-1'))
  state = { ...state, hits, player: { ...state.player, compute: 9 } }
  for (const uid of ids.map((_, i) => `c${i}`)) {
    const played = playCard(state, uid)
    if (!played.ok) throw new Error(played.reason)
    state = played.state
  }
  const events = endTurn(state, createRng('stage-2')).log.slice(state.log.length)
  return stageScript(events, programLines(state.program), BUGS.heisenbug.name, { reducedMotion: false })
}

// Checks a loop over a print under Vanish reads the reason once: its repeats fold into one missed step that says how many times it missed, as a raise's unreached cards fold into one.
test('a looped print that misses under Vanish reads the reason once', () => {
  const steps = vanishTurn(['for', 'print'])
  const missed = steps.filter((s) => s.kind === 'missed')
  expect(missed).toEqual([
    expect.objectContaining({ line: 1, say: 'The Heisenbug vanished when you looked at it with print. That print missed all 3 times.' }),
  ])
  expect(steps.filter((s) => s.kind === 'highlight').map((s) => (s.kind === 'highlight' ? s.line : -1))).toEqual([0, 1])
})

// Checks a print that misses twice in a loop under Vanish says "both times", since "all 2 times" isn't how anyone says it.
test('a print that misses twice under Vanish says both times', () => {
  const steps = vanishTurn(['forHits', 'print'], 2)
  const missed = steps.filter((s) => s.kind === 'missed')
  expect(missed.map((s) => s.say)).toEqual(['The Heisenbug vanished when you looked at it with print. That print missed both times.'])
})

// Checks a second print that misses on its own line doesn't read the whole reason again, only that it missed too.
test('a second print that misses under Vanish says it missed too', () => {
  const steps = vanishTurn(['print', 'print'])
  expect(steps.filter((s) => s.kind === 'missed').map((s) => s.say)).toEqual([
    'The Heisenbug vanished when you looked at it with print.',
    'print("hit") missed too.',
  ])
})
