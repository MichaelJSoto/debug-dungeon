/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: The Off-by-One Spider's elite typed round: print a numbered range without slipping one off either end.
 * Decision: It is a stdout round with no input, so it has exactly 1 printed-output test; both off-by-one mistakes change that output, so each wrong answer fails it. Version 1.1 (stage 6, Task 11): the hints mark their code with backticks, which the typed screen draws as code, so an expression is never set as prose or wrapped in the middle; the words are otherwise unchanged.
 */
import type { Challenge } from '../types.ts'

/** The Off-by-One Spider's typed rounds, keyed by id. */
export const SPIDER_CHALLENGES: Record<string, Challenge> = {
  'spider-range': {
    id: 'spider-range',
    tier: 3,
    bug: 'offByOneSpider',
    prompt: "Print my web's strands, numbered 1 to 5.",
    entry: { kind: 'stdout' },
    valueTests: [{ stdout: '1\n2\n3\n4\n5' }],
    behaviorChecks: [{ kind: 'usesLoop' }],
    reference: ['for i in range(1, 6):', '    print(i)'].join('\n'),
    wrongAnswers: [
      {
        code: ['for i in range(5):', '    print(i)'].join('\n'),
        why: 'range(5) counts 0 to 4, so the first strand comes out as 0. Start the range at 1.',
      },
      {
        code: ['for i in range(1, 5):', '    print(i)'].join('\n'),
        why: 'range(1, 5) stops just before 5, so the last strand is missing. Make the end one past 5.',
      },
    ],
    hints: {
      syntax: '`range(a, b)` stops one short of `b`, so pick an end that is one past the last number you want.',
      full: 'Loop with `for` over a `range` that starts at 1 and ends one past 5. Print the number each time around so every strand gets its own line.',
    },
    damageOnFail: 5,
  },
}
