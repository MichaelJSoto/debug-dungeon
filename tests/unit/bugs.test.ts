/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.7
 * Intent: Unit tests for the bugs: their data, intent text and the effect each intent has on a fight, including the floor 2 Indentation Imp, the Race Condition Rats, the tougher copies of the floor 1 bugs, the floor 2 typed bugs' names and intros, and floor 3's Stack Overflow Ogre and Heisenbug with the live Topple words.
 * Decision: Every test uses a five-card deck, so the whole deck is the hand on every turn and plays never depend on shuffle order; only the slug's pick and the rats' order are random. The slug's pick is checked against a mirror rng, and the rats' order is read back from the log, so the tests find a seed for each order instead of copying how the engine draws it. Version 1.3 (stage 5): floor 3's four typed bugs pose challenges before their TYPED_BUGS entries land in Task 7, so the speaker test lets those four ids through only while they are still missing; once Task 7 adds them, the exception list must go. Version 1.4 (stage 5): the floor 3 card bugs' numbers and fixed words are checked against the plan, and the Topple words against a fight's live plate count. Version 1.5 (stage 5, Task 7): the four floor 3 typed bugs have their TYPED_BUGS entries, so the pending exception is gone and their names and intros are checked against spec section 3 word for word. Version 1.6 (stage 5, Task 8): the Memory Leak alone carries a damageRise of 2, so its misses cost more each time; every other typed bug has none. Version 1.7 (stage 5, Task 12 fix round 1): floor 3's tuned numbers: the Ogre 26 HP, the Heisenbug 16 HP and Attack 5, and the Leak's rise 1.
 */
import { expect, test } from 'vitest'
import { BUGS, INTERRUPTED_TEXT, TYPED_BUGS, toppleText, toughen } from '../../src/core/bugs.ts'
import type { BugId, TypedBugId } from '../../src/core/bugs.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { makeCard } from '../../src/core/cards.ts'
import type { Card } from '../../src/core/cards.ts'
import { endTurn, playCard, startFight } from '../../src/core/fight.ts'
import type { FightState } from '../../src/core/fight.ts'
import { createRng } from '../../src/core/rng.ts'
import type { Rng } from '../../src/core/rng.ts'

/** An if card that only runs its body when x holds a value. */
const X_IS_NOT_NONE = { subject: 'x', op: 'is not None' } as const

// Starts a fight against one of the floor 1 bugs with a full-HP player and the given deck.
function start(bug: BugId, cards: Card[], rng: Rng = createRng('bugs')): FightState {
  return startFight(BUGS[bug], cards, { hp: 40, maxHp: 40 }, rng)
}

// Builds a deck of n print cards with the uids c0, c1, c2 and so on.
function prints(n: number): Card[] {
  return Array.from({ length: n }, (_, i) => makeCard('print', `c${i}`))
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

// Ends a turn with whatever is in the program, using a throwaway rng.
function end(state: FightState): FightState {
  return endTurn(state, createRng('t'))
}

// Checks that after the beetle's nullPoint the first card of the next program fizzles with a reason naming the if x is not None guard, the second still deals 3, and the effect then clears.
test('beetle nullPoint cancels the first card', () => {
  let s = start('nullPointerBeetle', prints(5))
  expect(s.bug.hp).toBe(20)
  s = end(s)
  expect(s.player.hp).toBe(34)
  s = end(s)
  expect(s.effects.nullPoint).toBe(true)
  s = end(play(s, 'c0', 'c1'))
  expect(s.bug.hp).toBe(17)
  expect(s.log).toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: 'c0' }))
  expect(s.log.filter((e) => e.kind === 'fizzle')).toHaveLength(1)
  expect(s.log.find((e) => e.kind === 'fizzle')).toMatchObject({ reason: expect.stringContaining('if x is not None') })
  expect(s.effects.nullPoint).toBe(false)
  expect(s.player.hp).toBe(28)
})

// Checks that an if x is not None as the first card runs normally under nullPoint, so its print and the next one deal 3 each.
test('beetle nullPoint is cancelled by if x is not None', () => {
  const cards = [
    makeCard('assign', 'c0'),
    makeCard('if', 'c1', { condition: X_IS_NOT_NONE }),
    makeCard('print', 'c2'),
    makeCard('print', 'c3'),
    makeCard('print', 'c4'),
  ]
  let s = end(play(start('nullPointerBeetle', cards), 'c0'))
  expect(s.player.vars.x).toBe(5)
  s = end(s)
  expect(s.effects.nullPoint).toBe(true)
  const logStart = s.log.length
  s = end(play(s, 'c1', 'c2', 'c3'))
  expect(s.bug.hp).toBe(14)
  expect(s.log.slice(logStart).filter((e) => e.kind === 'fizzle')).toEqual([])
  expect(s.effects.nullPoint).toBe(false)
})

// Checks that slime jumbles the one card the rng picks from the new hand, that it costs Compute but deals nothing, and that the jumble clears next turn.
test('slug jumbles exactly one card chosen by the rng', () => {
  const cards = prints(5)
  const rng = createRng('slime')
  let s = start('syntaxSlug', cards, rng)
  s = endTurn(s, rng)
  expect(s.player.hp).toBe(36)
  expect(s.effects.jumbled).toEqual([])
  s = endTurn(s, rng)
  const mirror = createRng('slime')
  mirror.shuffle(cards) // startFight shuffles the deck
  mirror.shuffle(cards) // turn 1 reshuffles five cards from the discard
  mirror.shuffle(cards) // turn 2 reshuffles five cards from the discard
  const expected = mirror.pick(s.hand).uid
  expect(s.effects.jumbled).toEqual([expected])
  const played = play(s, expected)
  expect(played.player.compute).toBe(2)
  const after = endTurn(played, rng)
  expect(after.bug.hp).toBe(16)
  expect(after.log).toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: expected }))
  expect(after.effects.jumbled).toEqual([])
})

// Checks that rename wipes x, so a later print(x) logs a NameError and deals 0 where it dealt 5 before.
test('termite rename makes print(x) a NameError for 0 damage', () => {
  const cards = [
    makeCard('assign', 'c0'),
    makeCard('print', 'c1'),
    makeCard('if', 'c2', { condition: X_IS_NOT_NONE }),
    makeCard('assign', 'c3'),
    makeCard('print', 'c4'),
  ]
  let s = end(play(start('typoTermite', cards), 'c0', 'c1'))
  expect(s.bug.hp).toBe(13)
  expect(s.player.vars.x).toBe(null)
  s = end(play(s, 'c2', 'c3', 'c4'))
  expect(s.bug.hp).toBe(13)
  expect(s.log).toContainEqual({ kind: 'nameError' })
  expect(s.player.hp).toBe(35)
})

// Checks that the looping moth heals 2 at the start of each bug turn (no second heal from its loopHeal intent), capped at its 24 max HP.
test('moth heals 2 per lap while looping', () => {
  let s = start('infiniteLoopMoth', prints(5))
  expect(s.bug.looping).toBe(true)
  s = end(play(s, 'c0', 'c1', 'c2'))
  expect(s.bug.hp).toBe(17)
  expect(s.bug.laps).toBe(1)
  s = end(s)
  expect(s.bug.hp).toBe(19)
  expect(s.player.hp).toBe(37)
  s = end(end(end(s)))
  expect(s.bug.hp).toBe(24)
  expect(s.bug.laps).toBe(5)
  expect(s.log.filter((e) => e.kind === 'heal')).toEqual([
    { kind: 'heal', target: 'bug', amount: 2 },
    { kind: 'heal', target: 'bug', amount: 2 },
    { kind: 'heal', target: 'bug', amount: 2 },
    { kind: 'heal', target: 'bug', amount: 2 },
    { kind: 'heal', target: 'bug', amount: 1 },
  ])
})

// Checks that if moth.laps > 2 holds back break until lap 3, then break stops the healing for good.
test('if moth.laps > 2 + break stops healing', () => {
  const cards = [
    makeCard('if', 'c0', { condition: { subject: 'moth.laps', op: '>', value: 2 } }),
    makeCard('break', 'c1'),
    makeCard('print', 'c2'),
    makeCard('print', 'c3'),
    makeCard('print', 'c4'),
  ]
  let s = end(play(start('infiniteLoopMoth', cards), 'c2', 'c3', 'c4'))
  expect(s.bug.hp).toBe(17)
  s = end(play(s, 'c0', 'c1'))
  expect(s.bug.looping).toBe(true)
  expect(s.bug.hp).toBe(19)
  s = end(play(s, 'c0', 'c1'))
  expect(s.bug.looping).toBe(true)
  expect(s.bug.hp).toBe(21)
  expect(s.bug.laps).toBe(3)
  s = end(play(s, 'c0', 'c1'))
  expect(s.log).toContainEqual({ kind: 'loopBroken' })
  expect(s.bug.looping).toBe(false)
  expect(s.bug.hp).toBe(21)
  s = end(play(s, 'c2', 'c3', 'c4'))
  expect(s.bug.hp).toBe(12)
  expect(s.bug.laps).toBe(5)
})

// Checks the moth's loopHeal line word for word, along with the floor 1 names, HP and intent cycles.
test('intent text matches the spec for the moth: "Looping: heals each turn, forever."', () => {
  expect(BUGS.infiniteLoopMoth.intentText.loopHeal).toBe('Looping: heals each turn, forever.')
  const floor1: BugId[] = ['nullPointerBeetle', 'syntaxSlug', 'typoTermite', 'infiniteLoopMoth']
  expect(floor1.map((id) => BUGS[id]).map((b) => [b.id, b.name, b.hp, b.intents])).toEqual([
    ['nullPointerBeetle', 'Null Pointer Beetle', 20, [{ kind: 'attack', amount: 6 }, { kind: 'nullPoint' }]],
    ['syntaxSlug', 'Syntax Slug', 16, [{ kind: 'attack', amount: 4 }, { kind: 'slime' }]],
    ['typoTermite', 'Typo Termite', 18, [{ kind: 'rename' }, { kind: 'attack', amount: 5 }]],
    ['infiniteLoopMoth', 'Infinite Loop Moth', 24, [{ kind: 'loopHeal', amount: 2 }, { kind: 'attack', amount: 3 }]],
  ])
})

/** The Indentation Imp's shove words, fixed by the plan. */
const SHOVE_TEXT = 'Shove: the first block in your next program loses its indent, so the card under it runs once, outside the block.'

// Returns the events logged after the first n, so a test reads only one turn.
function since(state: FightState, n: number) {
  return state.log.slice(n)
}

// Counts how many times the card with this uid started to run in the given events.
function runs(events: FightState['log'], uid: string): number {
  return events.filter((e) => e.kind === 'ran' && e.cardUid === uid).length
}

// Checks the Imp's and the Rats' data: names, HP, intent cycles and the fixed shove words.
test('the Imp and the Rats have the planned HP, intents and words', () => {
  const imp = BUGS.indentationImp
  expect([imp.name, imp.hp, imp.intents]).toEqual(['Indentation Imp', 20, [{ kind: 'shove' }, { kind: 'attack', amount: 5 }]])
  expect(imp.intentText.shove).toBe(SHOVE_TEXT)
  expect(imp.intentText.attack).toContain('5 damage')
  const rats = BUGS.raceConditionRats
  expect([rats.name, rats.hp, rats.intents]).toEqual(['Race Condition Rats', 22, [{ kind: 'race', amount: 4 }]])
  expect(rats.intentText.race).toContain('in a random order')
  expect(rats.intentText.race).toContain('4 damage')
  expect(rats.intentText.race).toContain('shield')
})

// Checks a shoved for runs with an empty body and the print under it runs once, outside the loop, for 3 damage instead of 9.
test('shoveRunsTheBodyOnceOutside', () => {
  let s = end(start('indentationImp', [makeCard('for', 'c0'), ...prints(4).map((c, i) => ({ ...c, uid: `c${i + 1}` }))]))
  expect(s.effects.shove).toBe(true)
  expect(s.player.hp).toBe(40)
  const from = s.log.length
  s = end(play(s, 'c0', 'c1'))
  const turn = since(s, from)
  expect(runs(turn, 'c0')).toBe(1)
  expect(runs(turn, 'c1')).toBe(1)
  expect(s.bug.hp).toBe(17)
  expect(turn).toContainEqual(expect.objectContaining({ kind: 'fizzle', cardUid: 'c0', reason: expect.stringContaining('Indentation Imp') }))
  expect(s.player.hp).toBe(35)
  expect(s.effects.shove).toBe(false)
})

// Checks a shoved try still adds its shield (spec call 12), so the Imp's attack is blocked while the print runs once outside.
test('shovedTryStillShields', () => {
  let s = end(start('indentationImp', [makeCard('tryExcept', 'c0'), ...prints(4).map((c, i) => ({ ...c, uid: `c${i + 1}` }))]))
  const from = s.log.length
  s = end(play(s, 'c0', 'c1'))
  const turn = since(s, from)
  expect(s.bug.hp).toBe(17)
  expect(turn).toContainEqual({ kind: 'blocked' })
  expect(turn.filter((e) => e.kind === 'fizzle')).toEqual([])
  expect(s.player.hp).toBe(40)
  expect(s.player.shield).toBe(0)
})

// Checks that when the shoved block's body is itself a header, the inner if moves out whole with its print, so the print runs once.
test('shoveMovesANestedBlockWhole', () => {
  const cards = [
    makeCard('for', 'c0'),
    makeCard('if', 'c1', { condition: { subject: 'bug.hp', op: '>', value: 0 } }),
    makeCard('print', 'c2'),
    makeCard('print', 'c3'),
    makeCard('print', 'c4'),
  ]
  let s = end(start('indentationImp', cards))
  s = { ...s, player: { ...s.player, compute: 4 } }
  const from = s.log.length
  s = end(play(s, 'c0', 'c1', 'c2'))
  const turn = since(s, from)
  expect(runs(turn, 'c1')).toBe(1)
  expect(runs(turn, 'c2')).toBe(1)
  expect(s.bug.hp).toBe(17)
})

// Checks the shove only reaches the first header even when plain cards come before it.
test('the shove skips plain cards and lands on the first header', () => {
  const cards = [makeCard('print', 'c0'), makeCard('for', 'c1'), makeCard('print', 'c2'), makeCard('print', 'c3'), makeCard('print', 'c4')]
  let s = end(start('indentationImp', cards))
  s = end(play({ ...s, player: { ...s.player, compute: 4 } }, 'c0', 'c1', 'c2'))
  expect(s.bug.hp).toBe(14)
})

// Checks the shove covers only the next program: one with no header still clears it, and the program after that loops in full.
test('shoveClearsAfterOneProgram', () => {
  const cards = [makeCard('for', 'c0'), ...prints(4).map((c, i) => ({ ...c, uid: `c${i + 1}` }))]
  let s = end(start('indentationImp', cards))
  expect(s.effects.shove).toBe(true)
  s = end(play(s, 'c1'))
  expect(s.effects.shove).toBe(false)
  expect(s.bug.hp).toBe(17)
  s = end(play(s, 'c0', 'c1'))
  expect(s.bug.hp).toBe(8)
})

// Plays one rats turn behind an upgraded try (2 shield) on the given seed and says which rat went first.
function ratsTurn(seed: string): { s: FightState; order: 'gnawFirst' | 'attackFirst'; turn: FightState['log'] } {
  const cards = [makeCard('tryExcept', 'c0', { upgraded: true }), ...prints(4).map((c, i) => ({ ...c, uid: `c${i + 1}` }))]
  const before = play(start('raceConditionRats', cards, createRng(seed)), 'c0', 'c1')
  const s = endTurn(before, createRng(`${seed}:end`))
  const turn = s.log.slice(s.log.findIndex((e) => e.kind === 'bugTurn'))
  const gnaw = turn.findIndex((e) => e.kind === 'gnaw')
  const attack = turn.findIndex((e) => e.kind === 'blocked' || (e.kind === 'damage' && e.target === 'player'))
  expect(gnaw).toBeGreaterThan(-1)
  expect(attack).toBeGreaterThan(-1)
  return { s, order: gnaw < attack ? 'gnawFirst' : 'attackFirst', turn }
}

// Finds the first of 50 seeds whose rats turn goes in the given order.
function seedFor(order: 'gnawFirst' | 'attackFirst'): string {
  const seed = Array.from({ length: 50 }, (_, i) => `race-${i}`).find((sd) => ratsTurn(sd).order === order)
  if (!seed) throw new Error(`no seed gives ${order}`)
  return seed
}

// Checks the same seed always gives the same order, and over 50 seeds both orders show up.
test('racedOrderComesFromTheSeed', () => {
  const orders = new Set<string>()
  for (let i = 0; i < 50; i++) {
    const a = ratsTurn(`race-${i}`)
    expect(ratsTurn(`race-${i}`).order).toBe(a.order)
    orders.add(a.order)
  }
  expect([...orders].sort()).toEqual(['attackFirst', 'gnawFirst'])
})

// Checks that when Gnaw goes first it takes both points of shield, so the 4-damage attack lands.
test('gnawFirstLetsTheAttackLand', () => {
  const { s, turn } = ratsTurn(seedFor('gnawFirst'))
  expect(turn).toContainEqual({ kind: 'gnaw', removed: 2 })
  expect(turn).toContainEqual({ kind: 'damage', target: 'player', amount: 4 })
  expect(s.player.hp).toBe(36)
  expect(s.player.shield).toBe(0)
})

// Checks that when the attack goes first one point of shield blocks it, then Gnaw clears the point that is left.
test('attackFirstIsBlockedThenGnawed', () => {
  const { s, turn } = ratsTurn(seedFor('attackFirst'))
  expect(turn).toContainEqual({ kind: 'blocked' })
  expect(turn).toContainEqual({ kind: 'gnaw', removed: 1 })
  expect(s.player.hp).toBe(40)
  expect(s.player.shield).toBe(0)
})

// Checks that an attack that ends the fight stops the turn, so Gnaw never runs after the player falls.
test('the rats stop once the player falls', () => {
  for (let i = 0; i < 20; i++) {
    const s = endTurn(startFight(BUGS.raceConditionRats, prints(5), { hp: 4, maxHp: 40 }, createRng(`fall-${i}`)), createRng(`fall-${i}:end`))
    expect(s.status).toBe('lost')
    const turn = s.log.slice(s.log.findIndex((e) => e.kind === 'bugTurn'))
    expect(turn.at(-1)).toEqual({ kind: 'damage', target: 'player', amount: 4 })
  }
})

// Checks toughen raises HP by half (floored) and every attack by 2, keeps the id and name, rewrites the damage words, and leaves the table alone.
test('toughenRaisesHpAndAttacks', () => {
  const beetle = toughen(BUGS.nullPointerBeetle)
  expect([beetle.id, beetle.name, beetle.hp]).toEqual(['nullPointerBeetle', 'Null Pointer Beetle', 30])
  expect(beetle.intents).toEqual([{ kind: 'attack', amount: 8 }, { kind: 'nullPoint' }])
  expect(beetle.intentText.attack).toBe('Chomps for 8 damage.')
  expect(beetle.intentText.nullPoint).toBe(BUGS.nullPointerBeetle.intentText.nullPoint)
  expect(BUGS.nullPointerBeetle.hp).toBe(20)
  expect(BUGS.nullPointerBeetle.intents[0]).toEqual({ kind: 'attack', amount: 6 })
  expect(toughen(BUGS.syntaxSlug).hp).toBe(24)
  expect(toughen(BUGS.typoTermite).hp).toBe(27)
  const moth = toughen(BUGS.infiniteLoopMoth)
  expect([moth.hp, moth.intents, moth.looping]).toEqual([36, [{ kind: 'loopHeal', amount: 2 }, { kind: 'attack', amount: 5 }], true])
  expect(moth.intentText.attack).toBe('Flutters into you for 5 damage.')
  const rats = toughen(BUGS.raceConditionRats)
  expect([rats.hp, rats.intents]).toEqual([33, [{ kind: 'race', amount: 6 }]])
  expect(rats.intentText.race).toContain('6 damage')
})

/** The four typed bugs floor 2 adds, with the names the player reads. */
const FLOOR_2_TYPED: [TypedBugId, string][] = [
  ['typeErrorToad', 'Type Error Toad'],
  ['scopeCreep', 'Scope Creep'],
  ['spiderEggs', 'Off-by-One Spider'],
  ['spaghettiHydra', 'Spaghetti Code Hydra'],
]

// Checks each floor 2 typed bug has its name and an intro that keeps to the voice rules: no long dashes and no Wrong or Invalid.
test.each(FLOOR_2_TYPED)('%s is a typed bug named %s with an intro in the house voice', (id, name) => {
  const bug = TYPED_BUGS[id]
  expect([bug.id, bug.name]).toEqual([id, name])
  expect(bug.intro.length).toBeGreaterThan(0)
  expect(bug.intro).toMatch(/\.$/)
  expect(bug.intro).not.toMatch(/[\u2013\u2014]/)
  expect(bug.intro).not.toMatch(/\b(wrong|invalid)\b/i)
})

// Checks the Hydra opens with the spec's line word for word.
test("the Hydra's intro is the spec's line", () => {
  expect(TYPED_BUGS.spaghettiHydra.intro).toBe(
    'The Spaghetti Code Hydra has three heads, and every one is tangled with another. Untangle them one at a time.',
  )
})

// Checks the floor 2 spider's intro is its own list version, not the floor 1 range line.
test("the floor 2 spider's intro is about its list of eggs", () => {
  expect(TYPED_BUGS.spiderEggs.intro).not.toBe(TYPED_BUGS.offByOneSpider.intro)
  expect(TYPED_BUGS.spiderEggs.intro).toMatch(/egg/)
})

// Checks every typed challenge is posed by a real typed bug or the senior dev, so a typed room can always show who is speaking.
test('every challenge names a typed bug or the senior dev', () => {
  for (const challenge of Object.values(PYTHON_CHALLENGES)) {
    expect(challenge.bug === 'seniorDev' || challenge.bug in TYPED_BUGS, challenge.id).toBe(true)
  }
})

/** Floor 3's typed bugs with their names and the intros spec section 3 gives them, word for word. */
const FLOOR_3_TYPED: [TypedBugId, string, string][] = [
  [
    'recursionWraith',
    'Recursion Wraith',
    'The Recursion Wraith splits into a smaller copy of itself every time you hit it, forever, unless something tells it when to stop.',
  ],
  ['boilerplateGolem', 'Boilerplate Golem', 'The Boilerplate Golem is built from five lines that could have been one. Say it in one line.'],
  [
    'danglingFileGhost',
    'Dangling File Ghost',
    'The Dangling File Ghost lives in every file that was opened and never closed. Open it so it closes itself.',
  ],
  ['memoryLeak', 'Memory Leak', 'The Memory Leak is filling the room. Every time you leave something open, it rises.'],
]

// Checks each floor 3 typed bug has its name and opens with the spec's intro word for word.
test.each(FLOOR_3_TYPED)('%s is a typed bug named %s with the spec intro', (id, name, intro) => {
  const { damageRise: _rise, ...words } = TYPED_BUGS[id]
  expect(words).toEqual({ id, name, intro })
})

// Checks only the Memory Leak's misses rise in cost, by 1 a miss; every other typed bug has a flat cost.
test('only the Memory Leak has a damageRise, of 1', () => {
  const rising = Object.values(TYPED_BUGS).filter((bug) => bug.damageRise !== undefined)
  expect(rising.map((bug) => [bug.id, bug.damageRise])).toEqual([['memoryLeak', 1]])
})

// Checks the interrupted words are the fixed copy from the plan.
test('the interrupted words are the fixed copy', () => {
  expect(INTERRUPTED_TEXT).toBe('Interrupted: skips its next move.')
})

/** The Heisenbug's Vanish words, fixed by the plan. */
const VANISH_TEXT = "Vanish: your next program's print cards miss. Damage that doesn't print still lands."

// Checks the floor 3 card bugs' data: names, HP, intent cycles and the fixed Vanish words.
test('the Ogre and the Heisenbug have the planned HP, intents and words', () => {
  const ogre = BUGS.stackOverflowOgre
  expect([ogre.name, ogre.hp, ogre.intents]).toEqual(['Stack Overflow Ogre', 26, [{ kind: 'stack' }, { kind: 'stack' }, { kind: 'topple', perPlate: 4 }]])
  expect(ogre.intentText.stack).toMatch(/plate/)
  expect(ogre.intentText.topple).toMatch(/^Topple: 4 damage for each/)
  const heisenbug = BUGS.heisenbug
  expect([heisenbug.name, heisenbug.hp, heisenbug.intents]).toEqual(['Heisenbug', 16, [{ kind: 'vanish' }, { kind: 'attack', amount: 5 }]])
  expect(heisenbug.intentText.vanish).toBe(VANISH_TEXT)
  expect(heisenbug.intentText.attack).toContain('5 damage')
})

// Checks the Topple words name the plates on the player right now and what they add up to, with one plate said as one.
test('toppleTextUsesLivePlates', () => {
  const s = start('stackOverflowOgre', prints(5))
  expect(toppleText(s)).toBe('Topple: 4 damage for each of your 0 plates (0).')
  const three = structuredClone(s)
  three.player.plates = 3
  expect(toppleText(three)).toBe('Topple: 4 damage for each of your 3 plates (12).')
  const one = structuredClone(s)
  one.player.plates = 1
  expect(toppleText(one)).toBe('Topple: 4 damage for each of your 1 plate (4).')
  let live = end(end(s))
  expect(toppleText(live)).toBe('Topple: 4 damage for each of your 2 plates (8).')
  live = end(live)
  expect(toppleText(live)).toBe('Topple: 4 damage for each of your 0 plates (0).')
})

// Checks toughen leaves a Topple's damage per plate alone and only makes attacks stronger, so a tough Heisenbug bites for 7 while Vanish stays as it was.
test('toughenLeavesToppleAndVanishAlone', () => {
  const ogre = toughen(BUGS.stackOverflowOgre)
  expect([ogre.hp, ogre.intents]).toEqual([39, [{ kind: 'stack' }, { kind: 'stack' }, { kind: 'topple', perPlate: 4 }]])
  expect(ogre.intentText).toEqual(BUGS.stackOverflowOgre.intentText)
  const heisenbug = toughen(BUGS.heisenbug)
  expect(heisenbug.intents).toEqual([{ kind: 'vanish' }, { kind: 'attack', amount: 7 }])
  expect(heisenbug.intentText.attack).toContain('7 damage')
  expect(heisenbug.intentText.vanish).toBe(VANISH_TEXT)
})
