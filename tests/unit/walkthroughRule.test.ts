/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.0
 * Intent: Checks the rule for when a walkthrough opens by itself and which of tier 7's parts it opens at.
 * Decision: The rule is a pure function of the difficulty, the first day, the save and the round's tier, so each case is one call on a plain save. The rule keeps its own copy of which tier 7 part teaches which rule, so it never pulls the walkthrough words in with it; one test holds that copy to TIER_7_PARTS, the walkthroughs' own list, so the two can never drift apart.
 */
import { expect, test } from 'vitest'
import type { BehaviorCheck } from '../../src/challenges/types.ts'
import { TIER_7_PARTS } from '../../src/content/walkthroughs.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'
import { autoOpenTier, openingPart } from '../../src/core/walkthroughRule.ts'

// Makes a save with the given proved tiers and walkthroughs seen.
function saveWith(provedTiers: number[], walkthroughsSeen: number[] = []): SaveData {
  return { ...structuredClone(DEFAULT_SAVE), provedTiers, walkthroughsSeen }
}

// Checks tier 7 opens at the part its rule checks, the first part with none, and other tiers always at 0.
test('openingPart opens tier 7 at the part its rule checks and every other tier at the start', () => {
  expect(openingPart(7, [{ kind: 'usesWith' }])).toBe(2)
  expect(openingPart(7, [])).toBe(0)
  expect(openingPart(7, [{ kind: 'usesLoop' }, { kind: 'usesComprehension' }])).toBe(1)
  expect(openingPart(7, [{ kind: 'usesComprehension' }, { kind: 'usesWith' }])).toBe(1)
  expect(openingPart(4, [{ kind: 'usesWith' }, { kind: 'usesLoop' }])).toBe(0)
})

// Checks the rule's own list of tier 7 parts agrees with the walkthroughs' list, rule by rule.
test('openingPart agrees with TIER_7_PARTS for every tier 7 rule', () => {
  const checks: Record<keyof typeof TIER_7_PARTS, BehaviorCheck> = {
    usesRecursion: { kind: 'usesRecursion', name: 'f' },
    usesComprehension: { kind: 'usesComprehension' },
    usesWith: { kind: 'usesWith' },
  }
  for (const kind of Object.keys(TIER_7_PARTS) as (keyof typeof TIER_7_PARTS)[]) {
    expect(openingPart(7, [checks[kind]])).toBe(TIER_7_PARTS[kind])
  }
})

// Checks a walkthrough never opens by itself on Student or in the first day.
test('autoOpenTier is null on Student and in the first day', () => {
  const save = saveWith([1, 2, 3])
  expect(autoOpenTier({ difficulty: 'student', tutorial: false, save, tier: 4 })).toBeNull()
  expect(autoOpenTier({ difficulty: 'beginner', tutorial: true, save, tier: 4 })).toBeNull()
})

// Checks a taught tier stays shut: seen, or one of tiers 1 to 3 proved by the first day.
test('autoOpenTier is null for a taught tier', () => {
  expect(autoOpenTier({ difficulty: 'beginner', tutorial: false, save: saveWith([1, 2, 3], [4]), tier: 4 })).toBeNull()
  expect(autoOpenTier({ difficulty: 'beginner', tutorial: false, save: saveWith([1, 2, 3]), tier: 3 })).toBeNull()
})

// Checks an untaught tier opens itself after the first day when Basics is taught.
test('autoOpenTier opens an untaught tier 4 after the first day', () => {
  expect(autoOpenTier({ difficulty: 'beginner', tutorial: false, save: saveWith([1, 2, 3]), tier: 4 })).toBe(4)
  expect(autoOpenTier({ difficulty: 'beginner', tutorial: false, save: saveWith([], [1]), tier: 7 })).toBe(7)
})

// Checks a player who skipped the first day gets Basics first, and Basics itself when the round is tier 1.
test('autoOpenTier opens Basics first when tier 1 is neither proved nor seen', () => {
  expect(autoOpenTier({ difficulty: 'beginner', tutorial: false, save: saveWith([]), tier: 4 })).toBe(1)
  expect(autoOpenTier({ difficulty: 'beginner', tutorial: false, save: saveWith([]), tier: 2 })).toBe(1)
  expect(autoOpenTier({ difficulty: 'beginner', tutorial: false, save: saveWith([]), tier: 1 })).toBe(1)
})
