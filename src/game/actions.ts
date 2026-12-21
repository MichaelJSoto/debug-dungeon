/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.9
 * Intent: Every action a screen can send to the game flow, in one list, so each screen only ever speaks this small vocabulary.
 * Decision: Actions carry plain data only (uids, seeds, times, runner results); anything random or time based is chosen by the caller and passed in, so the reducer stays pure and every run can be replayed from its actions. startRun carries the perks the run starts with, so a replay never reads them from the save; a startRun with no perks (every log from before The Repo) means none. buyPerk changes the save between runs and is never logged. openRepo and closeRepo only change which screen shows, so they are never logged either; openRepo may name a tier, so a report's concept link opens The Repo at that tier's reference card. passRoom carries nothing: it is a typed room's clear with no reward, and only the screen decides when to offer it. Version 1.6 (stage 5, Task 9): the shop's buy may be { duck: true }, a Rubber Duck, and askDuck carries nothing: it spends a duck on the typed round's latest failed run, and the screen works out the note itself from the result it already holds. Version 1.7 (stage 5, Task 10 fix): askDuck carries the code the asked-about run was sent with, so a reload that replays it can show the same note; the code is optional, since an older log's ask has none, and such an ask still spends its duck but shows no note. Version 1.8 (stage 6, Task 1): startRun and startTutorial may carry rules, the version of the game's rules the run is played under, and every new run or first day sends RULES_VERSION. Rules 2 make the full hint free on Beginner; a start with no rules, as every log from before stage 6 holds, keeps the old price of 10, so an old run that bought a full hint replays to the same Bug Bounty. Version 1.9 (stage 6, Task 2): walkthroughSeen names the concept tier whose walkthrough has just shown, so the save remembers it; it changes the save, not the run, so like buyPerk it is never logged.
 */
import type { PerkId } from '../core/perks.ts'
import type { Difficulty } from '../core/run.ts'
import type { SaveData } from '../core/save.ts'
import type { RoundResult } from '../runner/types.ts'

/** The version of the game's rules a new run is played under: 2 is stage 6, where the full hint is free on Beginner. A start action with no rules is from before stage 6. */
export const RULES_VERSION = 2

/** One thing the player (or the app around the game) did. */
export type GameAction =
  | { type: 'startTutorial'; rules?: number }
  | { type: 'startRun'; seed: string; difficulty: Difficulty; perks?: PerkId[]; rules?: number }
  | { type: 'enterRoom'; roomId: string }
  | { type: 'playCard'; uid: string }
  | { type: 'takeBack'; uid: string }
  | { type: 'endTurn' }
  | { type: 'typedResult'; result: RoundResult; nowMs: number }
  | { type: 'typedStart'; nowMs: number }
  | { type: 'useHint'; kind: 'syntax' | 'full' }
  | { type: 'askDuck'; code?: string }
  | { type: 'passRoom' }
  | { type: 'continue' }
  | { type: 'chooseReward'; pick: { card: string } | { upgrade: string } | 'skip' }
  | { type: 'shop'; buy: { card: string } | { upgrade: string } | { remove: string } | { duck: true } }
  | { type: 'rest' }
  | { type: 'descend' }
  | { type: 'toTitle' }
  | { type: 'settings'; patch: Partial<SaveData['settings']> }
  | { type: 'saveResult'; ok: boolean }
  | { type: 'continueRun' }
  | { type: 'buyPerk'; perk: PerkId }
  | { type: 'openRepo'; tier?: number }
  | { type: 'closeRepo' }
  | { type: 'walkthroughSeen'; tier: number }
