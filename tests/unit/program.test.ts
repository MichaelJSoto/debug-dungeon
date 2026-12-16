/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.1
 * Intent: Unit tests for the card data and the Python text the program panel shows for a row of cards, including a program shoved by the Indentation Imp.
 * Decision: Tests compare whole rendered strings, because the panel text is what the player reads and what the runner compiles, so every space matters.
 */
import { expect, test } from 'vitest'
import { CARD_DEFS, isHeader, makeCard } from '../../src/core/cards.ts'
import type { CardId } from '../../src/core/cards.ts'
import { programLines, programToPython } from '../../src/core/program.ts'

// Checks that a for card indents the print card under it.
test('for + print renders an indented loop', () => {
  expect(programToPython([makeCard('for', 'a'), makeCard('print', 'b')]))
    .toBe('for i in range(3):\n    print("hit")')
})

// Checks that print shows x once an assign card has stored it.
test('assign then print prints x', () => {
  expect(programToPython([makeCard('assign', 'a'), makeCard('print', 'b')]))
    .toBe('x = 5\nprint(x)')
})

// Checks that an if card renders its condition and indents its body.
test('if with condition then squash', () => {
  const c = makeCard('if', 'a', { condition: { subject: 'bug.hp', op: '<', value: 10 } })
  expect(programToPython([c, makeCard('squash', 'b')])).toBe('if bug.hp < 10:\n    squash()')
})

// Checks that a try card renders the try body and a matching except clause.
test('try/except renders both halves', () => {
  expect(programToPython([makeCard('tryExcept', 'a'), makeCard('print', 'b')]))
    .toBe('try:\n    print("hit")\nexcept Exception:\n    pass')
})

// Checks that a header at the end of the program still renders valid Python.
test('a header with nothing after it gets pass', () => {
  expect(programToPython([makeCard('for', 'a')])).toBe('for i in range(3):\n    pass')
})

// Checks that the upgraded for card loops four times.
test('upgraded for shows range(4)', () => {
  expect(programToPython([makeCard('for', 'a', { upgraded: true }), makeCard('print', 'b')])).toContain('range(4)')
})

// Checks that a header whose body is another header nests one more level each time.
test('chained headers nest and the card after the body returns to the first header level', () => {
  const ifCard = makeCard('if', 'b', { condition: { subject: 'moth.laps', op: '>', value: 2 } })
  expect(programToPython([makeCard('for', 'a'), ifCard, makeCard('print', 'c'), makeCard('break', 'd')]))
    .toBe('for i in range(3):\n    if moth.laps > 2:\n        print("hit")\nbreak')
})

// Checks that a try card with nothing after it fills both halves with pass.
test('a try card with nothing after it gets pass in both halves', () => {
  expect(programToPython([makeCard('tryExcept', 'a')])).toBe('try:\n    pass\nexcept Exception:\n    pass')
})

// Checks that an assign nested inside a header still counts as earlier for a later print.
test('assign nested inside a for still makes a later print show x', () => {
  const cond = makeCard('if', 'c', { condition: { subject: 'x', op: 'is not None' } })
  expect(programToPython([makeCard('for', 'a'), makeCard('assign', 'b'), cond, makeCard('print', 'd')]))
    .toBe('for i in range(3):\n    x = 5\nif x is not None:\n    print(x)')
})

// Checks the default if condition, the upgraded values, isHeader, and that makeCard never shares objects with CARD_DEFS.
test('makeCard applies defaults and upgrades without sharing objects', () => {
  expect(makeCard('if', 'a').condition).toEqual({ subject: 'bug.hp', op: '<', value: 10 })
  expect(makeCard('print', 'a', { upgraded: true }).damage).toBe(4)
  expect(makeCard('tryExcept', 'a', { upgraded: true }).blocks).toBe(2)
  expect(makeCard('squash', 'a', { upgraded: true }).cost).toBe(CARD_DEFS.squash.cost)
  const cond = { subject: 'bug.hp' as const, op: '<' as const, value: 5 }
  const card = makeCard('if', 'a', { condition: cond })
  cond.value = 99
  expect(card.condition?.value).toBe(5)
  const fresh = makeCard('if', 'b')
  fresh.condition!.value = 1
  expect(makeCard('if', 'c').condition?.value).toBe(10)
  const headers: CardId[] = ['if', 'for', 'tryExcept']
  expect(headers.every((id) => isHeader(makeCard(id, 'u')))).toBe(true)
  expect(isHeader(makeCard('print', 'u'))).toBe(false)
})

// Checks a shoved program reads as Python would: pass under the first header and its body moved out to the header's indent.
test('programPanelShowsTheShove', () => {
  const shove = { shove: true }
  expect(programToPython([makeCard('for', 'a'), makeCard('print', 'b')], shove)).toBe('for i in range(3):\n    pass\nprint("hit")')
  expect(programToPython([makeCard('tryExcept', 'a'), makeCard('print', 'b')], shove))
    .toBe('try:\n    pass\nexcept Exception:\n    pass\nprint("hit")')
  const ifCard = makeCard('if', 'b', { condition: { subject: 'moth.laps', op: '>', value: 2 } })
  expect(programToPython([makeCard('for', 'a'), ifCard, makeCard('print', 'c'), makeCard('break', 'd')], shove))
    .toBe('for i in range(3):\n    pass\nif moth.laps > 2:\n    print("hit")\nbreak')
  expect(programToPython([makeCard('print', 'a'), makeCard('for', 'b'), makeCard('print', 'c')], shove))
    .toBe('print("hit")\nfor i in range(3):\n    pass\nprint("hit")')
  expect(programToPython([makeCard('print', 'a'), makeCard('print', 'b')], shove)).toBe('print("hit")\nprint("hit")')
  expect(programToPython([makeCard('for', 'a')], shove)).toBe('for i in range(3):\n    pass')
  expect(programLines([makeCard('for', 'a'), makeCard('print', 'b')], shove)).toEqual([
    { text: 'for i in range(3):', cardUid: 'a' },
    { text: '    pass', cardUid: null },
    { text: 'print("hit")', cardUid: 'b' },
  ])
  expect(programToPython([makeCard('for', 'a'), makeCard('print', 'b')], { shove: false })).toBe('for i in range(3):\n    print("hit")')
})
