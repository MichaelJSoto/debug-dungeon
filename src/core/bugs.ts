/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: The bugs the player fights: their HP, the intents they cycle through, the words shown for each intent, the floor 1 bug data, and the two typed-round bugs.
 * Decision: Bugs are plain data in one BUGS table so balance changes are data edits; the fight engine owns what each intent does, and this file only imports the FightState type so there is no runtime import cycle.
 */
import type { FightState } from './fight.ts'

/** One move a bug can make on its turn. */
export type Intent =
  | { kind: 'attack'; amount: number }
  | { kind: 'nullPoint' }
  | { kind: 'slime' }
  | { kind: 'rename' }
  | { kind: 'loopHeal'; amount: number }

/** Every bug in the game. */
export type BugId = 'nullPointerBeetle' | 'syntaxSlug' | 'typoTermite' | 'infiniteLoopMoth'

/** The bugs fought by typing real Python instead of playing cards. */
export type TypedBugId = 'offByOneSpider' | 'logicBomb'

/** Any bug in the game, card or typed. */
export type AnyBugId = BugId | TypedBugId

/** A typed-round bug's name and the line it opens with. */
export interface TypedBugDef {
  id: TypedBugId
  name: string
  intro: string
}

/** The floor 1 elite and boss, fought in typed rounds; their challenges live in src/challenges. */
export const TYPED_BUGS: Record<TypedBugId, TypedBugDef> = {
  offByOneSpider: {
    id: 'offByOneSpider',
    name: 'Off-by-One Spider',
    intro: 'The Off-by-One Spider numbers its web from 0 and always stops one short. Number it right to get past.',
  },
  logicBomb: {
    id: 'logicBomb',
    name: 'Logic Bomb',
    intro: 'The Logic Bomb has three wires. Fix them one at a time; retries never run out.',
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

/** The four floor 1 bugs. */
export const BUGS: Record<BugId, BugDef> = {
  nullPointerBeetle: {
    id: 'nullPointerBeetle',
    name: 'Null Pointer Beetle',
    hp: 20,
    intents: [{ kind: 'attack', amount: 6 }, { kind: 'nullPoint' }],
    intentText: {
      attack: 'Chomps for 6 damage.',
      nullPoint: 'Null pointer: the first card of your next program does nothing, unless it is if x is not None.',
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
      rename: 'Rename: x goes missing. print(x) raises a NameError until x = 5 runs again.',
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
}

// Returns the intent the bug will carry out at the end of this turn; a bug always has at least one intent.
export function currentIntent(state: FightState): Intent {
  const { intents, intentIndex } = state.bug
  return intents[intentIndex % intents.length]
}
