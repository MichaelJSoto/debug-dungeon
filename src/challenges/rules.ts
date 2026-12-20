/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.3
 * Intent: The rules of every typed challenge with none of its words: who poses it, the concept tier it proves, what a miss costs and how many checks it has. The game flow and the typed fight rules read this table.
 * Decision: The reducer sits in the first screen's download, so it must not carry the challenges' prompts, hints and answers; the full challenges load with the typed screen instead. This table is written by hand next to them, and a shape test holds it to the same ids and numbers, so a new challenge that is missing here, or a changed tier or damage, fails CI. tests counts value tests and behaviors counts behavior checks, which is all checksLeft needs. Version 1.1 (stage 5): floor 3's six tier 7 challenges join the table. Version 1.2 (stage 5 fix round 1): leak-2 has five value tests, the new one keeping names with tmp_ in the middle. Version 1.3 (stage 5, Task 12 fix round 1): floor 3's elites cost 5 a miss and the Memory Leak's rounds 4, matching the tuned challenges.
 */
import type { Challenge } from './types.ts'

/** A challenge's rules without its words: id, tier, speaker and miss damage, plus how many value tests and behavior checks it has. */
export type ChallengeRules = Pick<Challenge, 'id' | 'tier' | 'bug' | 'damageOnFail'> & { tests: number; behaviors: number }

/** The rules of every Python challenge on all three floors, keyed by id. */
export const CHALLENGE_RULES: Record<string, ChallengeRules> = {
  'tutorial-t1': { id: 'tutorial-t1', tier: 1, bug: 'seniorDev', damageOnFail: 3, tests: 3, behaviors: 0 },
  'tutorial-t2': { id: 'tutorial-t2', tier: 2, bug: 'seniorDev', damageOnFail: 3, tests: 5, behaviors: 1 },
  'tutorial-t3': { id: 'tutorial-t3', tier: 3, bug: 'seniorDev', damageOnFail: 3, tests: 1, behaviors: 1 },
  'spider-range': { id: 'spider-range', tier: 3, bug: 'offByOneSpider', damageOnFail: 5, tests: 1, behaviors: 1 },
  'bomb-1': { id: 'bomb-1', tier: 2, bug: 'logicBomb', damageOnFail: 6, tests: 3, behaviors: 1 },
  'bomb-2': { id: 'bomb-2', tier: 3, bug: 'logicBomb', damageOnFail: 6, tests: 4, behaviors: 2 },
  'bomb-3': { id: 'bomb-3', tier: 3, bug: 'logicBomb', damageOnFail: 6, tests: 4, behaviors: 1 },
  'toad-flies': { id: 'toad-flies', tier: 6, bug: 'typeErrorToad', damageOnFail: 6, tests: 4, behaviors: 1 },
  'creep-grow': { id: 'creep-grow', tier: 5, bug: 'scopeCreep', damageOnFail: 6, tests: 3, behaviors: 1 },
  'spider-eggs': { id: 'spider-eggs', tier: 4, bug: 'spiderEggs', damageOnFail: 6, tests: 3, behaviors: 0 },
  'hydra-1': { id: 'hydra-1', tier: 4, bug: 'spaghettiHydra', damageOnFail: 7, tests: 4, behaviors: 1 },
  'hydra-2': { id: 'hydra-2', tier: 5, bug: 'spaghettiHydra', damageOnFail: 7, tests: 4, behaviors: 1 },
  'hydra-3': { id: 'hydra-3', tier: 6, bug: 'spaghettiHydra', damageOnFail: 7, tests: 4, behaviors: 1 },
  'wraith-copies': { id: 'wraith-copies', tier: 7, bug: 'recursionWraith', damageOnFail: 5, tests: 5, behaviors: 1 },
  'golem-parts': { id: 'golem-parts', tier: 7, bug: 'boilerplateGolem', damageOnFail: 5, tests: 4, behaviors: 1 },
  'ghost-lines': { id: 'ghost-lines', tier: 7, bug: 'danglingFileGhost', damageOnFail: 5, tests: 4, behaviors: 1 },
  'leak-1': { id: 'leak-1', tier: 7, bug: 'memoryLeak', damageOnFail: 4, tests: 3, behaviors: 1 },
  'leak-2': { id: 'leak-2', tier: 7, bug: 'memoryLeak', damageOnFail: 4, tests: 5, behaviors: 1 },
  'leak-3': { id: 'leak-3', tier: 7, bug: 'memoryLeak', damageOnFail: 4, tests: 4, behaviors: 1 },
}
