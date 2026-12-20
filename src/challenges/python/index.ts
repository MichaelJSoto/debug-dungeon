/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.2
 * Intent: Gathers every Python typed challenge, from all three floors, into one table that rooms look up by challenge id.
 * Decision: Content stays split by who poses it (tutorial, spider, Logic Bomb, and on floor 2 the Toad, Scope Creep, the spider's eggs and the Hydra) so each file is small; this file only merges them, and the shape test checks the merged ids so a clash between files cannot slip through. Version 1.2 (stage 5): floor 3 adds the Recursion Wraith, the Boilerplate Golem, the Dangling File Ghost and the Memory Leak, one file each.
 */
import type { Challenge } from '../types.ts'
import { TUTORIAL_CHALLENGES } from './tutorial.ts'
import { SPIDER_CHALLENGES } from './spider.ts'
import { LOGIC_BOMB_CHALLENGES } from './logicBomb.ts'
import { TOAD_CHALLENGES } from './toad.ts'
import { CREEP_CHALLENGES } from './creep.ts'
import { SPIDER_EGGS_CHALLENGES } from './spiderEggs.ts'
import { HYDRA_CHALLENGES } from './hydra.ts'
import { WRAITH_CHALLENGES } from './wraith.ts'
import { GOLEM_CHALLENGES } from './golem.ts'
import { GHOST_CHALLENGES } from './ghost.ts'
import { MEMORY_LEAK_CHALLENGES } from './memoryLeak.ts'

/** Every Python challenge on all three floors, keyed by id. */
export const PYTHON_CHALLENGES: Record<string, Challenge> = {
  ...TUTORIAL_CHALLENGES,
  ...SPIDER_CHALLENGES,
  ...LOGIC_BOMB_CHALLENGES,
  ...TOAD_CHALLENGES,
  ...CREEP_CHALLENGES,
  ...SPIDER_EGGS_CHALLENGES,
  ...HYDRA_CHALLENGES,
  ...WRAITH_CHALLENGES,
  ...GOLEM_CHALLENGES,
  ...GHOST_CHALLENGES,
  ...MEMORY_LEAK_CHALLENGES,
}
