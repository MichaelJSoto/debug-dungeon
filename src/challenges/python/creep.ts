/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Scope Creep's floor 2 elite typed round: a function that works only with what it is given and hands its answer back.
 * Decision: One challenge, tier 5 (functions), with a noGlobal check. The global wrong answer gets every value right, so only the behavior check catches it, which is the lesson. Python refuses global on a name that is also a parameter, so that wrong answer names its parameter start and keeps size as the outside name it reaches. Version 1.1 (stage 6, Task 11): the hints mark their code with backticks, which the typed screen draws as code, so an expression is never set as prose or wrapped in the middle; the words are otherwise unchanged.
 */
import type { Challenge } from '../types.ts'

/** What a failed test costs on a floor 2 elite. */
const CREEP_DAMAGE = 6

/** Scope Creep's typed rounds, keyed by id. */
export const CREEP_CHALLENGES: Record<string, Challenge> = {
  'creep-grow': {
    id: 'creep-grow',
    tier: 5,
    bug: 'scopeCreep',
    prompt: 'Return my new size, size plus step, without reading or changing anything outside grow.',
    entry: { kind: 'function', name: 'grow' },
    valueTests: [
      { args: [3, 2], expected: 5 },
      { args: [0, 0], expected: 0 },
      { args: [10, -4], expected: 6 },
    ],
    behaviorChecks: [{ kind: 'noGlobal' }],
    reference: ['def grow(size, step):', '    return size + step'].join('\n'),
    wrongAnswers: [
      {
        code: ['def grow(size, step):', '    print(size + step)'].join('\n'),
        why: 'print shows the new size on the screen but hands nothing back, so grow returns None. Use return instead.',
      },
      {
        code: ['size = 0', '', 'def grow(start, step):', '    global size', '    size = start + step', '    return size'].join('\n'),
        why: 'global size reaches outside grow and changes a name there, which is how scope creeps. Work only with the parameters and return the result.',
      },
    ],
    hints: {
      syntax: 'A function gets what it needs through its parameters and hands its answer back with return.',
      full: 'Add `step` to `size` and return the result. Leave `global` and `nonlocal` out: everything `grow` needs comes in as `size` and `step`.',
    },
    damageOnFail: CREEP_DAMAGE,
  },
}
