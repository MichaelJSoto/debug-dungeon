/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.2
 * Intent: The Recursion Wraith's floor 3 elite typed round: count how many copies one hit makes, by having copies() call itself on half the size until a base case stops it.
 * Decision: One challenge, tier 7 (recursion), with a usesRecursion check that carries the spec's why line, so a loop that gets every value right is caught by the rule and told why. Tests take 0 and 1 (both base cases) and 8 and 10, which halve to the same count, so size - 1 with a right base case still fails on counts. The missing base case recurses forever on 0 // 2, so it ends in a RecursionError under the player's limit, the Duck's showcase mistake. Version 1.1 (stage 5, Task 12 fix round 1): a miss costs 5, down from 7, so floor 3 is hard but not a wall in the balance runs. Version 1.2 (stage 6, Task 11): the hints mark their code with backticks, which the typed screen draws as code, so an expression is never set as prose or wrapped in the middle; the words are otherwise unchanged.
 */
import type { Challenge } from '../types.ts'

/** What a failed test costs on a floor 3 elite. */
const WRAITH_DAMAGE = 5

/** Why the Wraith asks copies() to call itself, shown under its failed usesRecursion rule and given for the loop wrong answer. */
const LOOP_WHY = 'The Wraith only stops for a base case. Make copies() call itself.'

/** The Recursion Wraith's typed rounds, keyed by id. */
export const WRAITH_CHALLENGES: Record<string, Challenge> = {
  'wraith-copies': {
    id: 'wraith-copies',
    tier: 7,
    bug: 'recursionWraith',
    prompt: 'Hit me and I split. Return how many copies a hit makes: 1 when size is 1 or less, otherwise 1 plus the copies of size // 2.',
    entry: { kind: 'function', name: 'copies' },
    valueTests: [
      { args: [1], expected: 1 },
      { args: [0], expected: 1 },
      { args: [2], expected: 2 },
      { args: [8], expected: 4 },
      { args: [10], expected: 4 },
    ],
    behaviorChecks: [{ kind: 'usesRecursion', name: 'copies', why: LOOP_WHY }],
    reference: ['def copies(size):', '    if size <= 1:', '        return 1', '    return 1 + copies(size // 2)'].join('\n'),
    wrongAnswers: [
      {
        code: ['def copies(size):', '    return 1 + copies(size // 2)'].join('\n'),
        why: 'With no base case every copy makes another copy, forever, until Python gives up with a RecursionError. Return 1 when size is 1 or less.',
      },
      {
        code: [
          'def copies(size):',
          '    count = 1',
          '    while size > 1:',
          '        size //= 2',
          '        count += 1',
          '    return count',
        ].join('\n'),
        why: LOOP_WHY,
      },
      {
        code: ['def copies(size):', '    if size <= 1:', '        return 1', '    return 1 + copies(size - 1)'].join('\n'),
        why: 'The base case is right, but size - 1 shrinks by one each time, so 8 makes 8 copies instead of 4. Halve it with size // 2.',
      },
    ],
    hints: {
      syntax: 'A function can call itself. The base case is an `if` that returns without calling again, so the calls stop.',
      full: 'If `size` is 1 or less, return 1. Otherwise return `1 + copies(size // 2)`.',
    },
    damageOnFail: WRAITH_DAMAGE,
  },
}
