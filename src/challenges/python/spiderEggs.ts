/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: The Off-by-One Spider's floor 2 list round: return the last egg in a nest of any length.
 * Decision: One challenge, tier 4 (collections), tested on nests of 1, 3 and 5 eggs. A nest is never empty, since an empty list has no last item, so it has no empty-list test. eggs[len(eggs)] is the design's own off-by-one example, and eggs[4] passes only the five-egg nest, so each wrong answer stops with an IndexError on a shorter nest. Version 1.1 (stage 6, Task 11): the hints mark their code with backticks, which the typed screen draws as code, so an expression is never set as prose or wrapped in the middle; the words are otherwise unchanged.
 */
import type { Challenge } from '../types.ts'

/** What a failed test costs on a floor 2 elite. */
const EGGS_DAMAGE = 6

/** The floor 2 spider's typed rounds, keyed by id. */
export const SPIDER_EGGS_CHALLENGES: Record<string, Challenge> = {
  'spider-eggs': {
    id: 'spider-eggs',
    tier: 4,
    bug: 'spiderEggs',
    prompt: 'My nest is a list of eggs, never empty. Return the last egg, whatever the size of the nest.',
    entry: { kind: 'function', name: 'last_egg' },
    valueTests: [
      { args: [['pale']], expected: 'pale' },
      { args: [['pale', 'spotted', 'gold']], expected: 'gold' },
      { args: [['one', 'two', 'three', 'four', 'five']], expected: 'five' },
    ],
    behaviorChecks: [],
    reference: ['def last_egg(eggs):', '    return eggs[-1]'].join('\n'),
    wrongAnswers: [
      {
        code: ['def last_egg(eggs):', '    return eggs[len(eggs)]'].join('\n'),
        why: 'A list of 3 has spots 0, 1 and 2, so eggs[len(eggs)] asks for a spot past the end and stops with an IndexError. The last spot is len(eggs) - 1.',
      },
      {
        code: ['def last_egg(eggs):', '    return eggs[4]'].join('\n'),
        why: 'eggs[4] only works when the nest holds five eggs or more. A smaller nest has no spot 4, so it stops with an IndexError. Use eggs[-1] to fit any size.',
      },
    ],
    hints: {
      syntax: 'Lists count from 0, so the last spot is `len(eggs) - 1`. A negative index counts from the end: `eggs[-1]` is the last item.',
      full: 'Return `eggs[-1]`, the last item at any length. `eggs[len(eggs)]` is one spot past the end.',
    },
    damageOnFail: EGGS_DAMAGE,
  },
}
