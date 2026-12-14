/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Types for the bugs the player fights: who they are, their HP and the intents they cycle through.
 * Decision: Types land first so the fight engine can be built and tested against them; the bug data and intent effects follow in their own step.
 */

/** One move a bug can make on its turn. */
export type Intent =
  | { kind: 'attack'; amount: number }
  | { kind: 'nullPoint' }
  | { kind: 'slime' }
  | { kind: 'rename' }
  | { kind: 'loopHeal'; amount: number }

/** Every bug in the game. */
export type BugId = 'nullPointerBeetle' | 'syntaxSlug' | 'typoTermite' | 'infiniteLoopMoth'

/** A bug's fixed data: its HP, the intents it cycles through in order, and the words shown for each intent. */
export interface BugDef {
  id: BugId
  name: string
  hp: number
  intents: Intent[]
  intentText: Record<Intent['kind'], string>
}
