/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 2.1
 * Intent: The bugs the player fights: their HP, the intents they cycle through, the words shown for each intent and for an interrupted bug, the floor 1, floor 2 and floor 3 card bug data, the tougher copies of earlier bugs, the live Topple words, and the typed-round bugs of all three floors with their names and opening lines.
 * Decision: Bugs are plain data in one BUGS table so balance changes are data edits; the fight engine owns what each intent does, and this file only imports the FightState type so there is no runtime import cycle. Tougher bugs are built by toughen from the floor 1 data rather than kept as a second table, so the two can never drift apart; it rewrites the damage number in the intent words too, so the header always tells the truth. The floor 2 spider is its own typed id (spiderEggs) with the floor 1 spider's name, so it can have its own list-version intro, sketch and report while the player still meets the same spider. upcomingIntents is the Linter perk's look ahead: the moves the bug will make, in order. A turn skipped by a raise is not a move and leaves the bug's place in its list where it was, so the look ahead after a skip starts at the move that was skipped. Version 1.7 (stage 5): floor 3 adds the Stack Overflow Ogre (Stack, Stack, Topple) and the Heisenbug (Vanish, Attack 6). A Topple's damage depends on the plates the player carries when it lands, so its header words come from toppleText, worked out from the fight state; the BugDef's own topple words are the general form, for the Linter's look ahead, where the count is not known yet. toughen changes only attacks and races, so a Topple keeps 4 a plate and Vanish stays Vanish. Version 1.8 (stage 5, Task 7): floor 3's typed bugs join TYPED_BUGS with the intros spec section 3 gives them, word for word: the Recursion Wraith, the Boilerplate Golem and the Dangling File Ghost (its elites, one picked by seed) and the Memory Leak (its boss). Version 1.9 (stage 5, Task 8): a typed bug may carry damageRise, how much each miss in its fight adds to the next miss's cost; only the Memory Leak has one (2), so its misses cost 5, 7, 9 and every other typed fight keeps its flat cost. Version 2.0 (stage 5, Task 12 fix round 1): floor 3's numbers come down so the floor is hard but not a wall in the balance runs: the Ogre has 26 HP (Topple still 4 a plate), the Heisenbug 16 HP and Attack 5 (its words say 5), and the Memory Leak's rise is 1, so its misses cost 4, 5, 6. Version 2.1 (stage 6, Task 11): the null pointer and rename words mark their code with backticks (if x is not None, x, print(x), x = 5), which the fight screen draws as code; the words are otherwise unchanged.
 */
import type { FightState } from './fight.ts'

/** One move a bug can make on its turn. */
export type Intent =
  | { kind: 'attack'; amount: number }
  | { kind: 'nullPoint' }
  | { kind: 'slime' }
  | { kind: 'rename' }
  | { kind: 'loopHeal'; amount: number }
  | { kind: 'shove' }
  | { kind: 'race'; amount: number }
  | { kind: 'stack' }
  | { kind: 'topple'; perPlate: number }
  | { kind: 'vanish' }

/** What a bug's header says in place of its next move when a raise KeyboardInterrupt will make it skip that move. */
export const INTERRUPTED_TEXT = 'Interrupted: skips its next move.'

/** Every card bug in the game, floors 1 to 3. */
export type BugId =
  | 'nullPointerBeetle'
  | 'syntaxSlug'
  | 'typoTermite'
  | 'infiniteLoopMoth'
  | 'indentationImp'
  | 'raceConditionRats'
  | 'stackOverflowOgre'
  | 'heisenbug'

/** The bugs fought by typing real Python instead of playing cards: floor 1's spider and Logic Bomb, floor 2's three elites and the Hydra, floor 3's three elites and the Memory Leak. */
export type TypedBugId =
  | 'offByOneSpider'
  | 'logicBomb'
  | 'typeErrorToad'
  | 'scopeCreep'
  | 'spiderEggs'
  | 'spaghettiHydra'
  | 'recursionWraith'
  | 'boilerplateGolem'
  | 'danglingFileGhost'
  | 'memoryLeak'

/** Any bug in the game, card or typed. */
export type AnyBugId = BugId | TypedBugId

/** A typed-round bug's name, the line it opens with, and how much each miss in its fight raises the next one's cost, if it does. */
export interface TypedBugDef {
  id: TypedBugId
  name: string
  intro: string
  /** HP each miss in the fight adds to the cost of the next miss; left out for a flat cost. */
  damageRise?: number
}

/** The elites and bosses of all three floors, fought in typed rounds; their challenges live in src/challenges. */
export const TYPED_BUGS: Record<TypedBugId, TypedBugDef> = {
  offByOneSpider: {
    id: 'offByOneSpider',
    name: 'Off-by-One Spider',
    intro: 'The Off-by-One Spider numbers its web from 0 and always stops one short. Number it right to get past.',
  },
  logicBomb: {
    id: 'logicBomb',
    name: 'Logic Bomb',
    intro: 'The Logic Bomb has three wires. Fix them one at a time.',
  },
  typeErrorToad: {
    id: 'typeErrorToad',
    name: 'Type Error Toad',
    intro: 'The Type Error Toad keeps its fly count as text and then tries to do sums with it. Turn the text into a number, and have a plan for when it isn\'t one.',
  },
  scopeCreep: {
    id: 'scopeCreep',
    name: 'Scope Creep',
    intro: 'Scope Creep was asked to grow one thing and has been spreading past its own box ever since. Keep the growing inside the function.',
  },
  spiderEggs: {
    id: 'spiderEggs',
    name: 'Off-by-One Spider',
    intro: 'The Off-by-One Spider is back with a nest of eggs, and it still reaches one past the end. Find the last egg to get past.',
  },
  spaghettiHydra: {
    id: 'spaghettiHydra',
    name: 'Spaghetti Code Hydra',
    intro: 'The Spaghetti Code Hydra has three heads, and every one is tangled with another. Untangle them one at a time.',
  },
  recursionWraith: {
    id: 'recursionWraith',
    name: 'Recursion Wraith',
    intro: 'The Recursion Wraith splits into a smaller copy of itself every time you hit it, forever, unless something tells it when to stop.',
  },
  boilerplateGolem: {
    id: 'boilerplateGolem',
    name: 'Boilerplate Golem',
    intro: 'The Boilerplate Golem is built from five lines that could have been one. Say it in one line.',
  },
  danglingFileGhost: {
    id: 'danglingFileGhost',
    name: 'Dangling File Ghost',
    intro: 'The Dangling File Ghost lives in every file that was opened and never closed. Open it so it closes itself.',
  },
  memoryLeak: {
    id: 'memoryLeak',
    name: 'Memory Leak',
    intro: 'The Memory Leak is filling the room. Every time you leave something open, it rises.',
    damageRise: 1,
  },
}

/** A bug's fixed data: its HP, the intents it cycles through in order, and the words shown for each intent it uses. */
export interface BugDef {
  id: BugId
  name: string
  hp: number
  intents: Intent[]
  /** Text for each intent kind this bug uses; kinds it never uses are left out. */
  intentText: Partial<Record<Intent['kind'], string>>
  /** True for a bug that starts the fight looping and heals at the start of every lap until a break stops it. */
  looping?: boolean
}

/** The four floor 1 bugs, the two floor 2 card bugs and the two floor 3 card bugs. */
export const BUGS: Record<BugId, BugDef> = {
  nullPointerBeetle: {
    id: 'nullPointerBeetle',
    name: 'Null Pointer Beetle',
    hp: 20,
    intents: [{ kind: 'attack', amount: 6 }, { kind: 'nullPoint' }],
    intentText: {
      attack: 'Chomps for 6 damage.',
      nullPoint: 'Null pointer: the first card of your next program does nothing, unless it is `if x is not None`.',
    },
  },
  syntaxSlug: {
    id: 'syntaxSlug',
    name: 'Syntax Slug',
    hp: 16,
    intents: [{ kind: 'attack', amount: 4 }, { kind: 'slime' }],
    intentText: {
      attack: 'Bumps into you for 4 damage.',
      slime: 'Slime: jumbles one card in your next hand. Played, it costs Compute and does nothing.',
    },
  },
  typoTermite: {
    id: 'typoTermite',
    name: 'Typo Termite',
    hp: 18,
    intents: [{ kind: 'rename' }, { kind: 'attack', amount: 5 }],
    intentText: {
      rename: 'Rename: `x` goes missing. `print(x)` raises a NameError until `x = 5` runs again.',
      attack: 'Nibbles you for 5 damage.',
    },
  },
  infiniteLoopMoth: {
    id: 'infiniteLoopMoth',
    name: 'Infinite Loop Moth',
    hp: 24,
    intents: [{ kind: 'loopHeal', amount: 2 }, { kind: 'attack', amount: 3 }],
    intentText: {
      loopHeal: 'Looping: heals each turn, forever.',
      attack: 'Flutters into you for 3 damage.',
    },
    looping: true,
  },
  indentationImp: {
    id: 'indentationImp',
    name: 'Indentation Imp',
    hp: 20,
    intents: [{ kind: 'shove' }, { kind: 'attack', amount: 5 }],
    intentText: {
      shove: 'Shove: the first block in your next program loses its indent, so the card under it runs once, outside the block.',
      attack: 'Jabs you with a pointy finger for 5 damage.',
    },
  },
  raceConditionRats: {
    id: 'raceConditionRats',
    name: 'Race Condition Rats',
    hp: 22,
    intents: [{ kind: 'race', amount: 4 }],
    intentText: {
      race: 'Two rats, in a random order: one bites for 4 damage, one gnaws away all your shield.',
    },
  },
  stackOverflowOgre: {
    id: 'stackOverflowOgre',
    name: 'Stack Overflow Ogre',
    hp: 26,
    intents: [{ kind: 'stack' }, { kind: 'stack' }, { kind: 'topple', perPlate: 4 }],
    intentText: {
      stack: 'Stack: piles one more plate on you. Plates do nothing until they topple.',
      topple: 'Topple: 4 damage for each plate on you.',
    },
  },
  heisenbug: {
    id: 'heisenbug',
    name: 'Heisenbug',
    hp: 16,
    intents: [{ kind: 'vanish' }, { kind: 'attack', amount: 5 }],
    intentText: {
      vanish: "Vanish: your next program's print cards miss. Damage that doesn't print still lands.",
      attack: 'Pops back into view and zaps you for 5 damage.',
    },
  },
}

/** How much a tougher copy multiplies a bug's HP by (rounded down). */
const TOUGH_HP = 1.5
/** How much a tougher copy adds to every attack. */
const TOUGH_ATTACK = 2

// Builds the floor 2 copy of a bug: HP times 1.5 rounded down, every attack 2 stronger, the damage words to match, and the same id and name.
export function toughen(bug: BugDef): BugDef {
  const intentText = { ...bug.intentText }
  const intents = bug.intents.map((intent): Intent => {
    if (intent.kind !== 'attack' && intent.kind !== 'race') return { ...intent }
    const amount = intent.amount + TOUGH_ATTACK
    const words = intentText[intent.kind]
    if (words) intentText[intent.kind] = words.replace(`${intent.amount} damage`, `${amount} damage`)
    return { ...intent, amount }
  })
  return { ...bug, hp: Math.floor(bug.hp * TOUGH_HP), intents, intentText }
}

// Writes the live Topple words: the damage per plate, the plates on the player right now, and what they add up to.
export function toppleText(state: FightState): string {
  const topple = state.bug.intents.find((intent) => intent.kind === 'topple')
  const perPlate = topple?.kind === 'topple' ? topple.perPlate : 0
  const plates = state.player.plates
  return `Topple: ${perPlate} damage for each of your ${plates} ${plates === 1 ? 'plate' : 'plates'} (${perPlate * plates}).`
}

// Returns the next n moves the bug will make, in order from its current one and wrapping round its list; a turn a raise skips is not a move, so it shifts these a turn later without changing them.
export function upcomingIntents(state: FightState, n: number): Intent[] {
  const { intents, intentIndex } = state.bug
  if (intents.length === 0) return []
  return Array.from({ length: Math.max(0, n) }, (_, i) => intents[(intentIndex + i) % intents.length])
}

// Returns the intent the bug will carry out at the end of this turn; a bug always has at least one intent.
export function currentIntent(state: FightState): Intent {
  const { intents, intentIndex } = state.bug
  return intents[intentIndex % intents.length]
}
