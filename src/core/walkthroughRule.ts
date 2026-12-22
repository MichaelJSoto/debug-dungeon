/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Decides when a walkthrough opens by itself on a typed round, and which of tier 7's three parts a round opens at.
 * Decision: Both answers are pure functions of the difficulty, the first day, the save, the round's tier and its rules, so the typed screen can ask on every round and a test can check every case without a screen. A walkthrough opens by itself only on Beginner, after the first day, for a tier the save hasn't taught; a player who skipped the first day has no Basics, so Basics comes first and leads on to the round's own tier. This file keeps its own small list of which tier 7 part teaches which rule rather than importing TIER_7_PARTS, because importing anything from the walkthroughs file would risk pulling every walkthrough's words in with whatever imports the rule; a unit test holds the two lists to each other, so they can't drift apart. Version 1.1 (stage 6, Task 5): the list holds no words, so it now lives here alone as TIER_7_PARTS and the walkthroughs file passes it on, which leaves one list and nothing to keep in step; BASICS is shared, so the panel names Basics the same way the rule does.
 */
import type { BehaviorCheck } from '../challenges/types.ts'
import type { Difficulty } from './run.ts'
import { walkthroughTaught } from './save.ts'
import type { SaveData } from './save.ts'

/** Which of tier 7's parts teaches each tier 7 rule, so a round opens at the part its rule checks; the walkthroughs' tier 7 parts come in this order. */
export const TIER_7_PARTS = { usesRecursion: 0, usesComprehension: 1, usesWith: 2 } as const

/** TIER_7_PARTS looked up by any rule's kind. */
const PART_OF_RULE: Partial<Record<BehaviorCheck['kind'], number>> = TIER_7_PARTS

/** The tier taught by the first walkthrough, which a player who skipped the first day sees before any other. */
export const BASICS = 1

/** The tier whose walkthrough has more than one part. */
const DEEPER = 7

// Gives the part a round's walkthrough opens at: on tier 7, the part of the first tier 7 rule the round checks, else the first part; every other tier has one part.
export function openingPart(tier: number, checks: readonly BehaviorCheck[]): number {
  if (tier !== DEEPER) return 0
  for (const check of checks) {
    const part = PART_OF_RULE[check.kind]
    if (part !== undefined) return part
  }
  return 0
}

// Gives the tier whose walkthrough opens by itself on this round, or null when none does: Basics first when it hasn't been taught, else the round's own tier.
export function autoOpenTier(args: { difficulty: Difficulty; tutorial: boolean; save: SaveData; tier: number }): number | null {
  const { difficulty, tutorial, save, tier } = args
  if (difficulty !== 'beginner' || tutorial || walkthroughTaught(save, tier)) return null
  return tier !== BASICS && !walkthroughTaught(save, BASICS) ? BASICS : tier
}
