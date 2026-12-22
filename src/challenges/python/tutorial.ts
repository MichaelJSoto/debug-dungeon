/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: The three tutorial typed rounds, posed by the senior dev's notes: text to number, an if/elif/else ladder, and a counting loop.
 * Decision: Function rounds get at least 3 value tests picked so every listed wrong answer fails one (hp 10 and 15 for bug_size), plus a zero test where the input is a number; the stdout round takes no input, so it has exactly 1 printed-output test. Version 1.1 (stage 6, Task 11): the hints mark their code with backticks, which the typed screen draws as code, so an expression is never set as prose or wrapped in the middle; the words are otherwise unchanged.
 */
import type { Challenge } from '../types.ts'

const TUTORIAL_DAMAGE = 3

/** The tutorial floor's typed rounds, keyed by id. */
export const TUTORIAL_CHALLENGES: Record<string, Challenge> = {
  'tutorial-t1': {
    id: 'tutorial-t1',
    tier: 1,
    bug: 'seniorDev',
    prompt: "The senior dev's note says bonus points arrive as text. Return the number plus 3.",
    entry: { kind: 'function', name: 'add_bonus' },
    valueTests: [
      { args: ['5'], expected: 8 },
      { args: ['0'], expected: 3 },
      { args: ['12'], expected: 15 },
    ],
    behaviorChecks: [],
    reference: ['def add_bonus(text):', '    return int(text) + 3'].join('\n'),
    wrongAnswers: [
      {
        code: ['def add_bonus(text):', '    return text + 3'].join('\n'),
        why: "text still holds text, and Python can't add a number to text, so this stops with a TypeError. Turn it into a number with int() first.",
      },
      {
        code: ['def add_bonus(text):', '    return text + "3"'].join('\n'),
        why: 'Adding two pieces of text sticks them together, so "5" turns into "53". Turn the text into a number, then add the number 3.',
      },
    ],
    hints: {
      syntax: '`int()` turns text like `"7"` into the number 7, so you can do math with it.',
      full: "Text and numbers don't add together. Turn the text into a number first, add 3 to it, and return the total.",
    },
    damageOnFail: TUTORIAL_DAMAGE,
  },
  'tutorial-t2': {
    id: 'tutorial-t2',
    tier: 2,
    bug: 'seniorDev',
    prompt: 'Return "small" under 10 HP, "medium" under 20, else "large".',
    entry: { kind: 'function', name: 'bug_size' },
    valueTests: [
      { args: [0], expected: 'small' },
      { args: [5], expected: 'small' },
      { args: [10], expected: 'medium' },
      { args: [15], expected: 'medium' },
      { args: [25], expected: 'large' },
    ],
    behaviorChecks: [{ kind: 'usesIf' }],
    reference: [
      'def bug_size(hp):',
      '    if hp < 10:',
      '        return "small"',
      '    elif hp < 20:',
      '        return "medium"',
      '    else:',
      '        return "large"',
    ].join('\n'),
    wrongAnswers: [
      {
        code: [
          'def bug_size(hp):',
          '    if hp < 10:',
          '        return "small"',
          '    else:',
          '        return "large"',
        ].join('\n'),
        why: 'With no middle check, anything 10 or over lands in else, so 15 HP comes back "large". Add an elif for under 20.',
      },
      {
        code: [
          'def bug_size(hp):',
          '    if hp <= 10:',
          '        return "small"',
          '    elif hp < 20:',
          '        return "medium"',
          '    else:',
          '        return "large"',
        ].join('\n'),
        why: 'hp <= 10 counts 10 as small, but 10 HP is medium. Use < 10 so a 10 moves on to the next check.',
      },
    ],
    hints: {
      syntax: '`elif` checks a new condition only when every check above it was `False`. `<` means strictly less than, so `10 < 10` is `False`.',
      full: 'Check the smallest size first: if `hp` is under 10, return `"small"`. Then an `elif` for under 20 returns `"medium"`. Anything left goes in `else`.',
    },
    damageOnFail: TUTORIAL_DAMAGE,
  },
  'tutorial-t3': {
    id: 'tutorial-t3',
    tier: 3,
    bug: 'seniorDev',
    prompt: 'Print each number from 1 to 3 on its own line.',
    entry: { kind: 'stdout' },
    valueTests: [{ stdout: '1\n2\n3' }],
    behaviorChecks: [{ kind: 'usesLoop' }],
    reference: ['for i in range(1, 4):', '    print(i)'].join('\n'),
    wrongAnswers: [
      {
        code: ['for i in range(3):', '    print(i)'].join('\n'),
        why: 'range(3) counts 0, 1, 2, so the numbers start one too low. Start the range at 1.',
      },
      {
        code: ['for i in range(1, 3):', '    print(i)'].join('\n'),
        why: 'range stops just before its end number, so range(1, 3) prints only 1 and 2. Make the end one past 3.',
      },
    ],
    hints: {
      syntax: '`range(a, b)` counts from `a` up to `b` but stops just before `b`. `range(3)` on its own starts at 0.',
      full: 'Use a `for` loop over a `range` that starts at 1 and ends one past 3. Print the loop variable each time around.',
    },
    damageOnFail: TUTORIAL_DAMAGE,
  },
}
