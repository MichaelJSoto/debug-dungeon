/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.4
 * Intent: Unit tests for the card data, the words on a card, and the Python text the program panel shows for a row of cards, including a program shoved by the Indentation Imp, the strike() line a def adds and the lines a raise leaves unreached.
 * Decision: Tests compare whole rendered strings, because the panel text is what the player reads and what the runner compiles, so every space matters. Version 1.3 (stage 5): the three floor 3 cards write the lines spec section 4 gives them, and their faces print live numbers (fall's sum, the hand count). Version 1.4 (stage 5, Task 7): fall's face says what fall(n) returns in words around whole expressions, so no prose sits inside a code fragment.
 */
import { expect, test } from 'vitest'
import { CARD_DEFS, STRIKE_UID, isHeader, makeCard } from '../../src/core/cards.ts'
import { cardFace, upgradedEffect } from '../../src/core/cardText.ts'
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
  const headers: CardId[] = ['if', 'for', 'tryExcept', 'forHits', 'defStrike']
  expect(headers.every((id) => isHeader(makeCard(id, 'u')))).toBe(true)
  expect(isHeader(makeCard('print', 'u'))).toBe(false)
  expect(isHeader(makeCard('raiseInterrupt', 'u'))).toBe(false)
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

// Checks the three floor 2 cards: their costs, their upgrades, and the Python each one writes.
test('programPanelShowsTheNewCards', () => {
  expect([CARD_DEFS.forHits.cost, CARD_DEFS.defStrike.cost, CARD_DEFS.raiseInterrupt.cost]).toEqual([2, 2, 1])
  expect(makeCard('defStrike', 'a', { upgraded: true }).cost).toBe(1)
  expect(makeCard('raiseInterrupt', 'a', { upgraded: true }).cost).toBe(1)
  expect(programToPython([makeCard('forHits', 'a'), makeCard('print', 'b')])).toBe('for h in hits:\n    print("hit")')
  expect(programToPython([makeCard('defStrike', 'a'), makeCard('print', 'b')])).toBe('def strike():\n    print("hit")')
  expect(programToPython([makeCard('raiseInterrupt', 'a'), makeCard('print', 'b')])).toBe('raise KeyboardInterrupt\nprint("hit")')
  expect(programToPython([makeCard('defStrike', 'a')])).toBe('def strike():\n    pass')
  expect(programToPython([makeCard('defStrike', 'a'), makeCard('print', 'b')], { shove: true })).toBe('def strike():\n    pass\nprint("hit")')
  expect(programToPython([makeCard('forHits', 'a'), makeCard('for', 'b'), makeCard('print', 'c')]))
    .toBe('for h in hits:\n    for i in range(3):\n        print("hit")')
})

// Checks a break saved inside def strike() with no loop of its own is written as a pass with a note, since Python refuses break outside a loop; inside a loop it stays a break.
test('aBreakInsideDefNeedsALoop', () => {
  expect(programToPython([makeCard('defStrike', 'a'), makeCard('break', 'b')])).toBe('def strike():\n    pass  # break only works inside a loop')
  expect(programToPython([makeCard('defStrike', 'a'), makeCard('for', 'b'), makeCard('break', 'c')]))
    .toBe('def strike():\n    for i in range(3):\n        break')
  expect(programToPython([makeCard('if', 'a'), makeCard('break', 'b')])).toBe('if bug.hp < 10:\n    break')
})

// Checks a saved strike() shows as one line at the top of later programs, tied to no card in the program, even when it is empty.
test('programPanelShowsTheStrikeLine', () => {
  const strike = [makeCard('print', 'strike:x')]
  expect(programLines([makeCard('print', 'a')], { strike })).toEqual([
    { text: 'strike()', cardUid: STRIKE_UID },
    { text: 'print("hit")', cardUid: 'a' },
  ])
  expect(programLines([], { strike: [] })).toEqual([{ text: 'strike()', cardUid: STRIKE_UID }])
  expect(programLines([makeCard('print', 'a')], { strike: null })).toEqual([{ text: 'print("hit")', cardUid: 'a' }])
  expect(programToPython([makeCard('for', 'a'), makeCard('print', 'b')], { strike, shove: true })).toBe('strike()\nfor i in range(3):\n    pass\nprint("hit")')
})

// Checks the lines of unreached cards are marked, including the lines a try adds and a header's pass, and no other line is.
test('programPanelGreysTheLinesARaiseLeavesUnreached', () => {
  const lines = programLines(
    [makeCard('print', 'a'), makeCard('raiseInterrupt', 'b'), makeCard('tryExcept', 'c'), makeCard('print', 'd'), makeCard('for', 'e')],
    { unreached: ['c', 'd', 'e'] },
  )
  expect(lines.map((l) => [l.text, l.unreached ?? false])).toEqual([
    ['print("hit")', false],
    ['raise KeyboardInterrupt', false],
    ['try:', true],
    ['    print("hit")', true],
    ['except Exception:', true],
    ['    pass', true],
    ['for i in range(3):', true],
    ['    pass', true],
  ])
})

// Checks the card faces print current values: how many items hits has now, the cheaper upgraded def, and what raise does.
test('newCardFacesPrintCurrentValues', () => {
  const forHits = makeCard('forHits', 'a')
  const upHits = makeCard('forHits', 'b', { upgraded: true })
  expect(cardFace(forHits).code).toBe('for h in hits:')
  expect(cardFace(forHits, { hits: 3 }).effect).toContain('hits has 3 items')
  expect(cardFace(upHits, { hits: 3 }).effect).toContain('hits has 4 items')
  expect(cardFace(forHits).effect).toContain('starts with 1 item')
  expect(cardFace(upHits).effect).toContain('starts with 2 items')
  expect(cardFace(makeCard('defStrike', 'c')).code).toBe('def strike():')
  expect(cardFace(makeCard('defStrike', 'c')).effect).toContain('strike()')
  expect(upgradedEffect(makeCard('defStrike', 'c'))).toMatch(/^Costs 1 Compute\./)
  expect(upgradedEffect(makeCard('forHits', 'a'))).toContain('starts with 2 items')
  const raise = cardFace(makeCard('raiseInterrupt', 'd'))
  expect(raise.code).toBe('raise KeyboardInterrupt')
  expect(raise.effect).toContain('skips its next move')
  expect([forHits, upHits].map((c) => cardFace(c, { hits: 3 }).label).join(' ')).not.toMatch(/\u2014/)
})

// Checks the three floor 3 cards: costs, upgrades, the with header, and the Python each one writes on the panel, as spec section 4 gives it.
test('programPanelShowsTheFloor3Cards', () => {
  expect([CARD_DEFS.withOpen.cost, CARD_DEFS.fall.cost, CARD_DEFS.sumHand.cost]).toEqual([1, 2, 1])
  expect([CARD_DEFS.fall.value, CARD_DEFS.sumHand.damage]).toEqual([3, 2])
  expect(makeCard('withOpen', 'a', { upgraded: true }).blocks).toBe(2)
  expect(makeCard('withOpen', 'a').blocks).toBeUndefined()
  expect(makeCard('fall', 'a', { upgraded: true }).value).toBe(4)
  expect(makeCard('sumHand', 'a', { upgraded: true }).damage).toBe(3)
  expect(isHeader(makeCard('withOpen', 'a'))).toBe(true)
  expect(isHeader(makeCard('fall', 'a')) || isHeader(makeCard('sumHand', 'a'))).toBe(false)
  expect(programLines([makeCard('withOpen', 'a'), makeCard('fall', 'b')])).toEqual([
    { text: 'with open("plates") as f:', cardUid: 'a' },
    { text: '    bug.hp -= fall(3)', cardUid: 'b' },
  ])
  expect(programToPython([makeCard('withOpen', 'a')])).toBe('with open("plates") as f:\n    pass')
  expect(programToPython([makeCard('withOpen', 'a'), makeCard('print', 'b')], { shove: true })).toBe('with open("plates") as f:\n    pass\nprint("hit")')
  expect(programToPython([makeCard('fall', 'a', { upgraded: true })])).toBe('bug.hp -= fall(4)')
  expect(programToPython([makeCard('sumHand', 'a')])).toBe('bug.hp -= sum([2 for c in hand])')
  expect(programToPython([makeCard('sumHand', 'a', { upgraded: true })])).toBe('bug.hp -= sum([3 for c in hand])')
  expect(programToPython([makeCard('defStrike', 'a'), makeCard('withOpen', 'b'), makeCard('break', 'c')]))
    .toBe('def strike():\n    with open("plates") as f:\n        pass  # break only works inside a loop')
})

// Checks the floor 3 card faces: with says it clears plates however its card ends, fall says what the function it calls returns in plain words around whole Python expressions (no prose inside a code fragment) and its sum, and the hand comprehension prints the live count.
test('floor3CardFacesPrintCurrentValues', () => {
  const withFace = cardFace(makeCard('withOpen', 'a'))
  expect(withFace.code).toBe('with open("plates") as f:')
  expect(withFace.effect).toMatch(/clears every plate/)
  expect(withFace.effect).toMatch(/even if/)
  expect(upgradedEffect(makeCard('withOpen', 'a'))).toMatch(/blocks 2 hits/)
  const fall = cardFace(makeCard('fall', 'b'))
  expect(fall.code).toBe('bug.hp -= fall(3)')
  expect(fall.effect).toBe('fall(n) returns 0 when n == 0, otherwise n + fall(n - 1). Each call waits on a smaller one: 3 + 2 + 1 = 6 damage.')
  expect(fall.effect).not.toMatch(/def |return 0,|: return/)
  expect(upgradedEffect(makeCard('fall', 'b'))).toContain('4 + 3 + 2 + 1 = 10 damage')
  const sum = makeCard('sumHand', 'c')
  expect(cardFace(sum).code).toBe('bug.hp -= sum([2 for c in hand])')
  expect(cardFace(sum).effect).toBe('Deals 2 damage for each card left in your hand when it runs.')
  expect(cardFace(sum, { handLeft: 3 }).effect).toContain('hand has 3 cards: 6 damage')
  expect(cardFace(sum, { handLeft: 1 }).effect).toContain('hand has 1 card: 2 damage')
  expect(cardFace(makeCard('sumHand', 'c', { upgraded: true }), { handLeft: 3 }).effect).toContain('hand has 3 cards: 9 damage')
  const all = [withFace, fall, cardFace(sum, { handLeft: 2 })].map((f) => f.label).join(' ')
  expect(all).not.toMatch(/\u2014/)
})
