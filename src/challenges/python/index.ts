/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Gathers every Python typed challenge into one table that rooms look up by challenge id.
 * Decision: Content stays split by who poses it (tutorial, spider, Logic Bomb) so each file is small; this file only merges them, and the shape test checks the merged ids so a clash between files cannot slip through.
 */
import type { Challenge } from '../types.ts'
import { TUTORIAL_CHALLENGES } from './tutorial.ts'
import { SPIDER_CHALLENGES } from './spider.ts'
import { LOGIC_BOMB_CHALLENGES } from './logicBomb.ts'

/** Every Python challenge in the first playable, keyed by id. */
export const PYTHON_CHALLENGES: Record<string, Challenge> = {
  ...TUTORIAL_CHALLENGES,
  ...SPIDER_CHALLENGES,
  ...LOGIC_BOMB_CHALLENGES,
}
