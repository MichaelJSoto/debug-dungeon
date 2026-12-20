/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.6
 * Intent: Checks the rule additions the screens need: turn playback events, program lines tagged by card, nested loop names, card text, typed bugs and bug reports.
 * Decision: The playback events are new kinds added beside the stage 1 events, so these tests also run the old fight and bug suites unchanged; card text is checked word for word because it is what the player reads. Version 1.4 (stage 5): reports may sit at tier 7, and the floor 3 card bugs' reports are checked against the plan. Version 1.5 (stage 5, Task 7): the four floor 3 typed bugs' reports sit at tier 7 and name the concept their round proves. Version 1.6 (stage 5, Task 11): the Golem's fix line is its room's comprehension in the reference's names, and the Memory Leak's shows its recursive count apart from the Ghost's with line.
 */
import { describe, expect, test } from 'vitest'
import { BUGS, TYPED_BUGS } from '../../src/core/bugs.ts'
import type { AnyBugId, BugDef } from '../../src/core/bugs.ts'
import { makeCard } from '../../src/core/cards.ts'
import type { Card, CardId } from '../../src/core/cards.ts'
import { cardFace } from '../../src/core/cardText.ts'
import { endTurn, playCard, startFight } from '../../src/core/fight.ts'
import type { FightState } from '../../src/core/fight.ts'
import { programLines, programToPython } from '../../src/core/program.ts'
import { createRng } from '../../src/core/rng.ts'
import { BUG_REPORTS } from '../../src/content/bugReports.ts'

// Builds a 30 HP test bug that attacks for 5 each turn.
function dummy(): BugDef {
  return { id: 'dummy', name: 'Dummy', hp: 30, intents: [{ kind: 'attack', amount: 5 }], intentText: {} } as unknown as BugDef
}

// Starts a fight with a five-card deck (uids c0 to c4) so the whole deck is the opening hand.
function start(ids: CardId[]): FightState {
  const deck = ids.map((id, i) => makeCard(id, `c${i}`))
  return startFight(dummy(), deck, { hp: 40, maxHp: 40 }, createRng('fight'))
}

// Plays cards by uid in order and ends the turn.
function playAndEnd(state: FightState, ...uids: string[]): FightState {
  for (const uid of uids) {
    const result = playCard(state, uid)
    if (!result.ok) throw new Error(result.reason)
    state = result.state
  }
  return endTurn(state, createRng('turn'))
}

describe('turn playback events', () => {
  // Checks a for card logs ran once and the print under it logs ran each time it repeats.
  test('for + print logs ran for the for card once and the print card 3 times', () => {
    const s = playAndEnd(start(['for', 'print', 'print', 'print', 'print']), 'c0', 'c1')
    const ran = s.log.filter((e) => e.kind === 'ran')
    expect(ran).toEqual([
      { kind: 'ran', cardUid: 'c0' },
      { kind: 'ran', cardUid: 'c1' },
      { kind: 'ran', cardUid: 'c1' },
      { kind: 'ran', cardUid: 'c1' },
    ])
  })

  // Checks each print's damage comes right after its ran event, so playback can pair them.
  test('damage follows the ran event of the card that dealt it', () => {
    const s = playAndEnd(start(['print', 'print', 'print', 'print', 'print']), 'c0', 'c1')
    const kinds = s.log.map((e) => e.kind)
    expect(kinds.slice(0, 4)).toEqual(['ran', 'damage', 'ran', 'damage'])
  })

  // Checks the bug's turn is marked, after the last card of the program.
  test('bugTurn comes after the last ran of the turn', () => {
    const s = playAndEnd(start(['print', 'print', 'print', 'print', 'print']), 'c0')
    const kinds = s.log.map((e) => e.kind)
    expect(kinds).toEqual(['ran', 'damage', 'bugTurn', 'damage'])
  })

  // Checks a fight won mid-program logs no bug turn.
  test('a bug that falls takes no turn', () => {
    let s = start(['squash', 'print', 'print', 'print', 'print'])
    s = { ...s, bug: { ...s.bug, hp: 5 } }
    s = playAndEnd(s, 'c0')
    expect(s.log.map((e) => e.kind)).toEqual(['ran', 'squashed'])
  })
})

describe('program lines', () => {
  // Checks each line carries the uid of the card that wrote it, and the try tail lines carry none.
  test('programLines tags each line with its card uid and try/except tail lines with null', () => {
    const cards = [makeCard('tryExcept', 't'), makeCard('print', 'p')]
    expect(programLines(cards)).toEqual([
      { text: 'try:', cardUid: 't' },
      { text: '    print("hit")', cardUid: 'p' },
      { text: 'except Exception:', cardUid: null },
      { text: '    pass', cardUid: null },
    ])
  })

  // Checks a header with nothing after it shows pass with no card.
  test('a header at the end gets a pass line with no card', () => {
    expect(programLines([makeCard('for', 'f')])).toEqual([
      { text: 'for i in range(3):', cardUid: 'f' },
      { text: '    pass', cardUid: null },
    ])
  })

  // Checks nested loops get their own variable names, as real Python code would.
  test('for + for + print renders for j in range(3) on the inner loop', () => {
    const cards = [makeCard('for', 'a'), makeCard('for', 'b'), makeCard('for', 'c'), makeCard('print', 'd')]
    expect(programToPython(cards)).toBe(
      'for i in range(3):\n    for j in range(3):\n        for k in range(3):\n            print("hit")',
    )
  })

  // Checks programToPython is exactly the lines joined, so the panel and the runner see the same text.
  test('programToPython joins programLines', () => {
    const cards: Card[] = [makeCard('assign', 'a'), makeCard('if', 'b', { condition: { subject: 'x', op: 'is not None' } }), makeCard('print', 'c')]
    expect(programToPython(cards)).toBe(programLines(cards).map((l) => l.text).join('\n'))
    expect(programToPython(cards)).toBe('x = 5\nif x is not None:\n    print(x)')
  })
})

describe('card text', () => {
  // Checks a print card shows its code and what it does.
  test('cardFace for print says print("hit") and Deals 3 damage', () => {
    const face = cardFace(makeCard('print', 'p'))
    expect(face.code).toBe('print("hit")')
    expect(face.effect).toBe('Deals 3 damage.')
  })

  // Checks an upgraded for card's label carries its new count and its cost.
  test('cardFace label for upgraded for says range(4) and costs 2 Compute', () => {
    const face = cardFace(makeCard('for', 'f', { upgraded: true }))
    expect(face.code).toBe('for i in range(4):')
    expect(face.label).toBe('for i in range(4):, upgraded, costs 2 Compute. Runs the next card 4 times.')
  })

  // Checks an if card shows its own condition.
  test('cardFace for if x is not None shows the condition', () => {
    const face = cardFace(makeCard('if', 'i', { condition: { subject: 'x', op: 'is not None' } }))
    expect(face.code).toBe('if x is not None:')
    expect(face.effect).toContain('x')
  })

  // Checks every card has text, a cost in its label, and no em dash.
  test.each(['print', 'assign', 'if', 'for', 'tryExcept', 'break', 'squash'] as CardId[])('%s has a code line, an effect and a label', (id) => {
    const card = makeCard(id, 'x')
    const face = cardFace(card)
    expect(face.code.length).toBeGreaterThan(0)
    expect(face.effect).toMatch(/\.$/)
    expect(face.label).toContain(`costs ${card.cost} Compute`)
    expect(`${face.code}${face.effect}${face.label}`).not.toMatch(/\u2014/)
  })
})

describe('typed bugs and bug reports', () => {
  // Checks the two typed bugs have names and intros.
  test('Off-by-One Spider and Logic Bomb are typed bugs', () => {
    expect(TYPED_BUGS.offByOneSpider.name).toBe('Off-by-One Spider')
    expect(TYPED_BUGS.logicBomb.name).toBe('Logic Bomb')
  })

  const ALL_BUGS: AnyBugId[] = [...(Object.keys(BUGS) as AnyBugId[]), ...(Object.keys(TYPED_BUGS) as AnyBugId[])]

  // Checks every bug, card or typed, has a bug report with a one-line fix in real Python and no em dash.
  test.each(ALL_BUGS)('%s has a bug report with a one-line fix', (id) => {
    const report = BUG_REPORTS[id]
    expect(report.fix).not.toContain('\n')
    expect(report.fix.length).toBeGreaterThan(0)
    expect(report.whatItDid.length).toBeGreaterThan(0)
    expect(report.concept.length).toBeGreaterThan(0)
    expect([1, 2, 3, 4, 5, 6, 7]).toContain(report.tier)
    expect(JSON.stringify(report)).not.toMatch(/\u2014/)
  })

  // Checks the floor 2 spider's list report is its own card at tier 4 (collections), apart from the floor 1 range report (call 15).
  test('the spider eggs report is a tier 4 card of its own', () => {
    expect(BUG_REPORTS.spiderEggs.tier).toBe(4)
    expect(BUG_REPORTS.spiderEggs.fix).not.toBe(BUG_REPORTS.offByOneSpider.fix)
  })

  // Checks each floor 2 typed bug's report sits at a floor 2 tier and keeps to the voice rules: no long dashes and no Wrong or Invalid.
  test.each(['typeErrorToad', 'scopeCreep', 'spiderEggs', 'spaghettiHydra'] as AnyBugId[])('%s has a floor 2 report in the house voice', (id) => {
    const report = BUG_REPORTS[id]
    expect([4, 5, 6]).toContain(report.tier)
    const text = `${report.whatItDid} ${report.concept}`
    expect(text).not.toMatch(/[\u2013\u2014]/)
    expect(text).not.toMatch(/\b(wrong|invalid)\b/i)
  })

  // Checks the floor 3 card bugs' reports carry the planned concept, tier 7 and fix line, in the house voice.
  test('the Ogre and the Heisenbug have their planned tier 7 reports', () => {
    const ogre = BUG_REPORTS.stackOverflowOgre
    expect([ogre.concept, ogre.tier, ogre.fix]).toEqual([
      'Recursion needs a base case, or calls pile up until the stack falls over',
      7,
      '    if n == 0: return  # the base case stops the pile',
    ])
    const heisenbug = BUG_REPORTS.heisenbug
    expect([heisenbug.concept, heisenbug.tier]).toEqual(['Some bugs change when you watch them. Reason about the values instead of only printing them', 7])
    for (const report of [ogre, heisenbug]) expect(`${report.whatItDid} ${report.concept}`).not.toMatch(/[\u2013\u2014]|\b(wrong|invalid)\b/i)
  })

  // Checks each floor 3 typed bug's report sits at tier 7, names its concept, and keeps to the house voice with a one-line fix.
  test.each([
    ['recursionWraith', /base case/],
    ['boilerplateGolem', /comprehension/],
    ['danglingFileGhost', /with/],
    ['memoryLeak', /with/],
  ] as [AnyBugId, RegExp][])('%s has its tier 7 report', (id, concept) => {
    const report = BUG_REPORTS[id]
    expect(report.tier).toBe(7)
    expect(report.concept).toMatch(concept)
    expect(`${report.whatItDid} ${report.concept} ${report.fix}`).not.toMatch(/[\u2013\u2014]|\b(wrong|invalid)\b/i)
  })

  // Checks the Golem's fix line is the comprehension its challenge teaches, in the reference's own names, and the Memory Leak's fix line shows its recursion apart from the Ghost's with line, with its report's words naming files.
  test('the Golem and Memory Leak reports show the lines their rooms teach', () => {
    expect(BUG_REPORTS.boilerplateGolem.fix).toBe('return [part.upper() for part in parts if part != ""]')
    const leak = BUG_REPORTS.memoryLeak
    expect(leak.fix).not.toBe(BUG_REPORTS.danglingFileGhost.fix)
    expect(leak.fix).not.toMatch(/\bwith\b/)
    expect(leak.fix).toMatch(/^total \+= count_leaks\(item\)  # /)
    expect(leak.whatItDid).toContain('Closing files with with')
  })

  // Checks the Hydra's report names what head 2 really copies, the doubling bite(power) should hand back, and its fix comment uses a contraction like the rest of the voice.
  test('the Hydra report names the copied doubling in the house voice', () => {
    const report = BUG_REPORTS.spaghettiHydra
    expect(report.whatItDid).toMatch(/doubling/)
    expect(report.whatItDid).not.toMatch(/same sum/)
    expect(report.fix).toBe("total += bite(power)  # call it, don't copy it")
  })

  // Checks no intent text or typed bug intro uses an em dash.
  test('every BugDef intent text and TYPED_BUGS intro has no em dash', () => {
    const text = JSON.stringify([Object.values(BUGS).map((b) => b.intentText), Object.values(TYPED_BUGS).map((b) => b.intro)])
    expect(text).not.toMatch(/\u2014/)
  })
})
