/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: The Logic Bomb boss's three typed rounds: pick a wire color, count live wires, and cut wires until the first red one.
 * Decision: Each round has at least 3 value tests chosen so every listed wrong answer fails one, including zero or an empty list where the input allows it (0 for wire_color, a list with False for count_live, a list with no "red" for cut_until_red). Version 1.1 (stage 6, Task 11): the hints mark their code with backticks, which the typed screen draws as code, so an expression is never set as prose or wrapped in the middle; the words are otherwise unchanged.
 */
import type { Challenge } from '../types.ts'

const BOMB_DAMAGE = 6

/** The Logic Bomb's typed rounds, keyed by id. */
export const LOGIC_BOMB_CHALLENGES: Record<string, Challenge> = {
  'bomb-1': {
    id: 'bomb-1',
    tier: 2,
    bug: 'logicBomb',
    prompt: 'Return "red" for negative wires, "black" for zero, "green" otherwise.',
    entry: { kind: 'function', name: 'wire_color' },
    valueTests: [
      { args: [-3], expected: 'red' },
      { args: [0], expected: 'black' },
      { args: [7], expected: 'green' },
    ],
    behaviorChecks: [{ kind: 'usesIf' }],
    reference: [
      'def wire_color(n):',
      '    if n < 0:',
      '        return "red"',
      '    elif n == 0:',
      '        return "black"',
      '    else:',
      '        return "green"',
    ].join('\n'),
    wrongAnswers: [
      {
        code: [
          'def wire_color(n):',
          '    if n < 0:',
          '        return "red"',
          '    if n >= 0:',
          '        return "green"',
          '    if n == 0:',
          '        return "black"',
        ].join('\n'),
        why: 'When n is 0, n >= 0 is already True, so 0 gets "green" before the zero check ever runs. Check for 0 before the catch-all.',
      },
    ],
    hints: {
      syntax: 'In an `if`, `elif`, `else` chain, Python runs only the first branch whose condition is `True` and skips the rest.',
      full: 'Start with `if n < 0` for `"red"`. Next, an `elif` for `n == 0` gives `"black"`. Let `else` return `"green"` for everything left.',
    },
    damageOnFail: BOMB_DAMAGE,
  },
  'bomb-2': {
    id: 'bomb-2',
    tier: 3,
    bug: 'logicBomb',
    prompt: 'Return how many wires are True.',
    entry: { kind: 'function', name: 'count_live' },
    valueTests: [
      { args: [[true, false, true]], expected: 2 },
      { args: [[false, false]], expected: 0 },
      { args: [[]], expected: 0 },
      { args: [[true, true, true]], expected: 3 },
    ],
    behaviorChecks: [{ kind: 'usesLoop' }, { kind: 'noLibraryCall', name: 'sum' }],
    reference: [
      'def count_live(wires):',
      '    count = 0',
      '    for wire in wires:',
      '        if wire:',
      '            count += 1',
      '    return count',
    ].join('\n'),
    wrongAnswers: [
      {
        code: ['def count_live(wires):', '    return len(wires)'].join('\n'),
        why: 'len() counts every wire, live or not. Loop over the wires and count only the ones that are True.',
      },
    ],
    hints: {
      syntax: '`for wire in wires:` visits each item in turn. `count += 1` adds one to a counter you set to 0 before the loop.',
      full: 'Start a counter at 0, loop over the wires, and add 1 each time a wire is `True`. Return the counter after the loop. Count by hand here, not with `sum()`.',
    },
    damageOnFail: BOMB_DAMAGE,
  },
  'bomb-3': {
    id: 'bomb-3',
    tier: 3,
    bug: 'logicBomb',
    prompt: 'Return the list of wires cut before the first "red", not including it.',
    entry: { kind: 'function', name: 'cut_until_red' },
    valueTests: [
      { args: [['blue', 'green', 'red', 'yellow']], expected: ['blue', 'green'] },
      { args: [['blue', 'yellow']], expected: ['blue', 'yellow'] },
      { args: [[]], expected: [] },
      { args: [['red', 'blue']], expected: [] },
    ],
    behaviorChecks: [{ kind: 'usesLoop' }],
    reference: [
      'def cut_until_red(wires):',
      '    cut = []',
      '    for wire in wires:',
      '        if wire == "red":',
      '            break',
      '        cut.append(wire)',
      '    return cut',
    ].join('\n'),
    wrongAnswers: [
      {
        code: [
          'def cut_until_red(wires):',
          '    cut = []',
          '    for wire in wires:',
          '        cut.append(wire)',
          '        if wire == "red":',
          '            break',
          '    return cut',
        ].join('\n'),
        why: 'This adds each wire before checking it, so "red" ends up in the list. Check for "red" and break before you append.',
      },
      {
        code: [
          'def cut_until_red(wires):',
          '    cut = []',
          '    for wire in wires:',
          '        if wire != "red":',
          '            cut.append(wire)',
          '    return cut',
        ].join('\n'),
        why: 'Without break, the loop keeps going past "red" and cuts the wires after it too. Stop the loop the moment you reach "red".',
      },
    ],
    hints: {
      syntax: '`break` leaves a loop right away. `cut.append(wire)` adds `wire` to the end of the list `cut`.',
      full: 'Start with an empty list. Loop over the wires; when you reach `"red"`, `break` before adding it. Otherwise append the wire. Return the list.',
    },
    damageOnFail: BOMB_DAMAGE,
  },
}
