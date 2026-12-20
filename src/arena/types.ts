/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.5
 * Intent: The shared types between the fight screen and the arena: one playback step, the commands the arena takes, and the handle a mounted arena gives back.
 * Decision: These live in their own file with no Phaser import, so the screens can name them without pulling Phaser into the first download. Version 1.3 (stage 5): steps for the Ogre's plates and Topple and for a print the Heisenbug's Vanish made miss. Version 1.4 (stage 5, Task 6): a Topple step carries the plates and the damage each, since each plate is its own hit, and a closed step says what a with block cleared when it ended. Version 1.5 (stage 5, Task 11): a nameError step may be marked local, when strike() read its own x before setting it, so the arena and the live region can name it UnboundLocalError.
 */
import type { AnyBugId } from '../core/bugs.ts'
import type { Palette } from '../ui/tokens.ts'

/** Who the arena can draw: any bug, or the senior dev who runs the tutorial's typed rounds. */
export type ArenaSubject = AnyBugId | 'seniorDev'

/** What happens in one playback step; a line is an index into the program panel's lines. */
export type StageStepBody =
  | { kind: 'highlight'; line: number }
  | { kind: 'hitBug'; amount: number }
  | { kind: 'hitPlayer'; amount: number }
  | { kind: 'healBug'; amount: number }
  | { kind: 'blocked' }
  | { kind: 'fizzle'; line: number | null; reason: string }
  | { kind: 'bugTurn' }
  | { kind: 'squashed' }
  | { kind: 'loopBroken' }
  | { kind: 'nameError'; line: number | null; local?: true }
  | { kind: 'gnaw'; removed: number }
  | { kind: 'interrupted' }
  | { kind: 'unreached'; lines: number[] }
  | { kind: 'plate'; plates: number }
  | { kind: 'topple'; plates: number; perPlate: number }
  | { kind: 'missed'; line: number | null; reason: string }
  | { kind: 'closed'; line: number | null; plates: number; shield: number }

/** One playback step: what happens, how long it takes, and the sentence the live region reads. */
export type StageStep = StageStepBody & { ms: number; say: string }

/** A command from the fight screen to the arena. */
export type ArenaCommand =
  | { kind: 'show'; bugId: ArenaSubject }
  | { kind: 'step'; step: StageStep }
  | { kind: 'look'; palette: Palette; reducedMotion: boolean }

/** A mounted arena: send it commands, and destroy it when the screen leaves. */
export interface ArenaHandle {
  send(cmd: ArenaCommand): void
  destroy(): void
}
