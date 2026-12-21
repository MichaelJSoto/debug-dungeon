/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.3
 * Intent: The Boilerplate Golem's floor 3 elite typed round: keep the parts that aren't empty, in capitals, in one line with a list comprehension.
 * Decision: One challenge, tier 7 (list comprehensions), with a usesComprehension check that carries the spec's why line, so the five-line loop that gets every value right is caught by the rule and told why. Tests cover an empty list, an empty part in the middle and a list of only empty parts, so a comprehension that forgets its filter fails on values. Version 1.1 (stage 5, Task 12 fix round 1): a miss costs 5, down from 7, so floor 3 is hard but not a wall in the balance runs. Version 1.2 (stage 6, Task 6): the comprehension rule names loud_parts, so it looks only where the answer runs (loud_parts and the helpers it calls), and a comprehension in a helper nothing calls no longer passes it. Version 1.3 (stage 6, Task 11): the hints mark their code with backticks, which the typed screen draws as code, so an expression is never set as prose or wrapped in the middle; the words are otherwise unchanged.
 */
import type { Challenge } from '../types.ts'

/** What a failed test costs on a floor 3 elite. */
const GOLEM_DAMAGE = 5

/** Why the Golem asks for a comprehension, shown under its failed usesComprehension rule and given for the five-line loop. */
const LOOP_WHY = "That works, but it's the boilerplate the Golem is made of. Build the list in one line with [... for part in parts if ...]."

/** The Boilerplate Golem's typed rounds, keyed by id. */
export const GOLEM_CHALLENGES: Record<string, Challenge> = {
  'golem-parts': {
    id: 'golem-parts',
    tier: 7,
    bug: 'boilerplateGolem',
    prompt: "I'm five lines that could be one. Return my parts that aren't empty, in capitals, in the same order, built in one line.",
    entry: { kind: 'function', name: 'loud_parts' },
    valueTests: [
      { args: [[]], expected: [] },
      { args: [['arm', '', 'leg']], expected: ['ARM', 'LEG'] },
      { args: [['', '']], expected: [] },
      { args: [['head', 'chest']], expected: ['HEAD', 'CHEST'] },
    ],
    behaviorChecks: [{ kind: 'usesComprehension', name: 'loud_parts', why: LOOP_WHY }],
    reference: ['def loud_parts(parts):', '    return [part.upper() for part in parts if part != ""]'].join('\n'),
    wrongAnswers: [
      {
        code: [
          'def loud_parts(parts):',
          '    loud = []',
          '    for part in parts:',
          '        if part != "":',
          '            loud.append(part.upper())',
          '    return loud',
        ].join('\n'),
        why: LOOP_WHY,
      },
      {
        code: ['def loud_parts(parts):', '    return [part.upper() for part in parts]'].join('\n'),
        why: 'This shouts every part, the empty ones too, so "" stays in the list. End the comprehension with if part != "" to keep only real parts.',
      },
    ],
    hints: {
      syntax: '`[x.upper() for x in items if x != ""]` builds a new list in one line, keeping only the items the `if` lets through.',
      full: 'Return `[part.upper() for part in parts if part != ""]`.',
    },
    damageOnFail: GOLEM_DAMAGE,
  },
}
