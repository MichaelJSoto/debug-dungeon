/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.3
 * Intent: The Spaghetti Code Hydra boss's three typed rounds, one per head: untangle a list, make one function call another, and count past bad text with try.
 * Decision: The heads cover tiers 4, 5 and 6 in order, so beating the Hydra proves all three. hydra-2 defines bite before bites, so the editor opens on bite and the copied-code wrong answer gets every value right and is caught only by the callsFunction check; the check itself carries the spec's why line, so the player reads it under the failed rule, and the wrong answer keeps the same line. Function rounds test an empty list where the input allows one. Version 1.2 (stage 5, Task 9): The forgotten return's why line says what to hand back without spelling out the line, since the Rubber Duck now shows wrong answers' why lines to players and a note must never hand over a line of the reference. Version 1.3 (stage 6, Task 11): the hints mark their code with backticks, which the typed screen draws as code, so an expression is never set as prose or wrapped in the middle; the words are otherwise unchanged.
 */
import type { Challenge } from '../types.ts'

/** What a failed test costs on any Hydra head. */
const HYDRA_DAMAGE = 7

/** Why hydra-2 asks bites to use bite, shown under its failed callsFunction rule and given for the copied-code wrong answer. */
const COPY_WHY = 'Copying the same code into two places is how spaghetti starts. Call bite() instead.'

/** The Spaghetti Code Hydra's typed rounds, keyed by id. */
export const HYDRA_CHALLENGES: Record<string, Challenge> = {
  'hydra-1': {
    id: 'hydra-1',
    tier: 4,
    bug: 'spaghettiHydra',
    prompt: 'Return a new list of my heads with every "knot" taken out, in the same order.',
    entry: { kind: 'function', name: 'untangle' },
    valueTests: [
      { args: [[]], expected: [] },
      { args: [['knot', 'knot']], expected: [] },
      { args: [['bite', 'knot', 'knot', 'snap']], expected: ['bite', 'snap'] },
      { args: [['knot', 'hiss']], expected: ['hiss'] },
    ],
    behaviorChecks: [{ kind: 'usesLoop' }],
    reference: [
      'def untangle(heads):',
      '    kept = []',
      '    for head in heads:',
      '        if head != "knot":',
      '            kept.append(head)',
      '    return kept',
    ].join('\n'),
    wrongAnswers: [
      {
        code: [
          'def untangle(heads):',
          '    for head in heads:',
          '        if head == "knot":',
          '            heads.remove(head)',
          '    return heads',
        ].join('\n'),
        why: 'Removing from heads while the loop walks it shifts the items, so a knot right after another knot gets skipped. Build a new list instead.',
      },
      {
        code: [
          'def untangle(heads):',
          '    kept = []',
          '    for head in heads:',
          '        if head != "knot":',
          '            kept.append(head)',
          '    return heads',
        ].join('\n'),
        why: 'This builds the clean list but returns heads, the original, knots and all. Return the new list.',
      },
    ],
    hints: {
      syntax: '`kept = []` starts a new list and `kept.append(head)` adds to it. Changing a list while a `for` loop walks it makes the loop skip items.',
      full: 'Start an empty list, loop over `heads`, and append every head that is not `"knot"`. Return the new list, not `heads`.',
    },
    damageOnFail: HYDRA_DAMAGE,
  },
  'hydra-2': {
    id: 'hydra-2',
    tier: 5,
    bug: 'spaghettiHydra',
    prompt: 'Write bite(power) that returns power * 2, then bites(powers) that returns the total of bite for each power.',
    entry: { kind: 'function', name: 'bites' },
    valueTests: [
      { args: [[]], expected: 0 },
      { args: [[3]], expected: 6 },
      { args: [[1, 2, 3]], expected: 12 },
      { args: [[5, 0]], expected: 10 },
    ],
    behaviorChecks: [{ kind: 'callsFunction', caller: 'bites', callee: 'bite', why: COPY_WHY }],
    reference: [
      'def bite(power):',
      '    return power * 2',
      '',
      'def bites(powers):',
      '    total = 0',
      '    for power in powers:',
      '        total += bite(power)',
      '    return total',
    ].join('\n'),
    wrongAnswers: [
      {
        code: [
          'def bite(power):',
          '    return power * 2',
          '',
          'def bites(powers):',
          '    total = 0',
          '    for power in powers:',
          '        total += power * 2',
          '    return total',
        ].join('\n'),
        why: COPY_WHY,
      },
      {
        code: [
          'def bite(power):',
          '    return power * 2',
          '',
          'def bites(powers):',
          '    total = 0',
          '    for power in powers:',
          '        total += bite(power)',
        ].join('\n'),
        why: 'The total is added up but never handed back, so bites returns None. Hand the total back with a return after the loop.',
      },
    ],
    hints: {
      syntax: 'One function can call another by name: `bite(power)` runs `bite` and gives back what it returns.',
      full: '`bite` returns `power * 2`. In `bites`, start a total at 0, add `bite(power)` for each power, and return the total after the loop.',
    },
    damageOnFail: HYDRA_DAMAGE,
  },
  'hydra-3': {
    id: 'hydra-3',
    tier: 6,
    bug: 'spaghettiHydra',
    prompt: "Return the total of my teeth written as whole numbers in text, skipping any item that isn't one.",
    entry: { kind: 'function', name: 'count_teeth' },
    valueTests: [
      { args: [['3', '4']], expected: 7 },
      { args: [['3', 'fang', '2']], expected: 5 },
      { args: [[]], expected: 0 },
      { args: [['fang']], expected: 0 },
    ],
    behaviorChecks: [{ kind: 'usesTry' }],
    reference: [
      'def count_teeth(items):',
      '    total = 0',
      '    for item in items:',
      '        try:',
      '            total += int(item)',
      '        except ValueError:',
      '            pass',
      '    return total',
    ].join('\n'),
    wrongAnswers: [
      {
        code: [
          'def count_teeth(items):',
          '    total = 0',
          '    for item in items:',
          '        total += int(item)',
          '    return total',
        ].join('\n'),
        why: 'int("fang") stops with a ValueError, so one bad item ends the whole count. Wrap int(item) in try and skip the item in except ValueError.',
      },
      {
        code: [
          'def count_teeth(items):',
          '    total = 0',
          '    for item in items:',
          '        try:',
          '            total += int(item)',
          '        except ValueError:',
          '            return total',
          '    return total',
        ].join('\n'),
        why: 'return inside except ends the whole function at the first bad item, so the teeth after it never count. Use pass to skip the item and keep looping.',
      },
    ],
    hints: {
      syntax: '`try:` `int(item)` with `except ValueError:` lets you skip text that is not a whole number and keep going.',
      full: 'Start a total at 0. Loop over `items`; in `try`, add `int(item)` to the total; in `except ValueError`, `pass`. Return the total after the loop.',
    },
    damageOnFail: HYDRA_DAMAGE,
  },
}
