/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.2
 * Intent: The Type Error Toad's floor 2 elite typed round: turn a fly count written as text into a number, and fall back when the text isn't a whole number.
 * Decision: One challenge, tier 6 (errors), with a usesTry check. The bare except wrong answer hides a typo (mor) inside its try, so it hands back more for every input, good ones too; that makes it fail a value test for the very reason a bare except is risky, instead of passing by luck. Version 1.1 (stage 5, Task 9): The ValueError wrong answer's why line says what except should hand back without spelling out the line, since the Rubber Duck now shows wrong answers' why lines to players and a note must never hand over a line of the reference. Version 1.2 (stage 6, Task 11): the hints mark their code with backticks, which the typed screen draws as code, so an expression is never set as prose or wrapped in the middle; the words are otherwise unchanged.
 */
import type { Challenge } from '../types.ts'

/** What a failed test costs on a floor 2 elite. */
const TOAD_DAMAGE = 6

/** The Type Error Toad's typed rounds, keyed by id. */
export const TOAD_CHALLENGES: Record<string, Challenge> = {
  'toad-flies': {
    id: 'toad-flies',
    tier: 6,
    bug: 'typeErrorToad',
    prompt: "My flies arrive as text. Return the count plus more, or just more when the text isn't a whole number.",
    entry: { kind: 'function', name: 'add_flies' },
    valueTests: [
      { args: ['3', 2], expected: 5 },
      { args: ['12', 0], expected: 12 },
      { args: ['lots', 2], expected: 2 },
      { args: ['', 4], expected: 4 },
    ],
    behaviorChecks: [{ kind: 'usesTry' }],
    reference: [
      'def add_flies(count_text, more):',
      '    try:',
      '        return int(count_text) + more',
      '    except ValueError:',
      '        return more',
    ].join('\n'),
    wrongAnswers: [
      {
        code: ['def add_flies(count_text, more):', '    return count_text + more'].join('\n'),
        why: "count_text is still text, and Python can't add a number to text, so this stops with a TypeError. Turn it into a number with int() first.",
      },
      {
        code: ['def add_flies(count_text, more):', '    return int(count_text) + more'].join('\n'),
        why: 'int("lots") stops with a ValueError, because "lots" isn\'t a whole number. Put int() inside try, and in except ValueError give back just the new flies, as the Toad asked.',
      },
      {
        code: [
          'def add_flies(count_text, more):',
          '    try:',
          '        return int(count_text) + mor',
          '    except:',
          '        return more',
        ].join('\n'),
        why: 'A bare except: catches every error, even the typo mor inside the try, so good input gets more back too. Catch ValueError only, so other mistakes still show.',
      },
    ],
    hints: {
      syntax: '`try:` runs code that might fail. `except ValueError:` runs instead when `int()` is handed text that is not a whole number.',
      full: 'Inside `try`, return `int(count_text) + more`. Under `except ValueError:`, return `more`, so `"lots"` and `""` give back just `more`.',
    },
    damageOnFail: TOAD_DAMAGE,
  },
}
