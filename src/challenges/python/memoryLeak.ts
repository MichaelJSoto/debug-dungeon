/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.5
 * Intent: The Memory Leak boss's three typed rounds, one per tier 7 concept: read a file's first line with with, keep what's still used with a comprehension, and count leaks in boxes inside boxes with recursion.
 * Decision: All three rounds are tier 7, so beating the Leak proves tier 7 if the floor's elite didn't. A miss costs 4 here; the rising flood (4, 5, 6) is the typed bug's own rule, not the challenges'. Each round's check carries a why line in the Leak's voice, since a right answer written the long way is the leak this boss is about. Objects are plain names, so the comprehension round needs no dicts. The recursion round tests a box three lists deep, so a fixed number of nested loops can't pass it, and its wrong answers are the top level only count and a self call whose count is thrown away. Version 1.1 (stage 5 fix round 1): the comprehension round tests names with tmp_ in the middle, which must be kept, so a filter that drops any name holding tmp_ anywhere can't pass. Version 1.2 (stage 5, Task 9): The thrown-away count's why line says what to add without spelling out the line, since the Rubber Duck now shows wrong answers' why lines to players and a note must never hand over a line of the reference. Version 1.3 (stage 5, Task 12 fix round 1): a miss costs 4 and the flood rises by 1 (4, 5, 6), so floor 3 is hard but not a wall in the balance runs. Version 1.4 (stage 6, Task 6): the comprehension round's rule names still_used, so it looks only where the answer runs (still_used and the helpers it calls), and a comprehension in a helper nothing calls no longer passes it. Version 1.5 (stage 6, Task 11): the hints mark their code with backticks, which the typed screen draws as code, so an expression is never set as prose or wrapped in the middle; the words are otherwise unchanged.
 */
import type { Challenge } from '../types.ts'

/** What a failed test costs on any Memory Leak round, before the flood rises. */
const LEAK_DAMAGE = 4

/** Why leak-1 asks for a with block, shown under its failed rule and given for the open file wrong answer. */
const OPEN_WHY = 'Leave a file open and the leak rises. A with block closes it however the function ends.'

/** Why leak-2 asks for a comprehension, shown under its failed rule and given for the loop wrong answer. */
const LOOP_WHY = 'Every extra line is more for the leak to fill. Build the list in one line with [... for name in objects if ...].'

/** Why leak-3 asks count_leaks() to call itself, shown under its failed rule. */
const DEPTH_WHY = 'Boxes hold boxes to any depth, so no fixed number of loops reaches the bottom. Make count_leaks() call itself on each inner list.'

/** The Memory Leak's typed rounds, keyed by id. */
export const MEMORY_LEAK_CHALLENGES: Record<string, Challenge> = {
  'leak-1': {
    id: 'leak-1',
    tier: 7,
    bug: 'memoryLeak',
    prompt: 'Return the first line of the file at path without its newline, or "" when the file is empty. Leave it open and I rise.',
    entry: { kind: 'function', name: 'first_line' },
    valueTests: [
      { args: ['drips.txt'], expected: 'drip', files: { 'drips.txt': 'drip\ndrop\n' } },
      { args: ['dry.txt'], expected: '', files: { 'dry.txt': '' } },
      { args: ['puddle.txt'], expected: 'puddle', files: { 'puddle.txt': 'puddle' } },
    ],
    behaviorChecks: [{ kind: 'usesWith', why: OPEN_WHY }],
    reference: ['def first_line(path):', '    with open(path) as f:', '        return f.readline().rstrip("\\n")'].join('\n'),
    wrongAnswers: [
      {
        code: ['def first_line(path):', '    f = open(path)', '    return f.readline().rstrip("\\n")'].join('\n'),
        why: OPEN_WHY,
      },
      {
        code: ['def first_line(path):', '    with open(path) as f:', '        return f.readline()'].join('\n'),
        why: "readline() keeps the \"\\n\" at the end of the line, so you hand back 'drip\\n', not 'drip'. Take it off with .rstrip(\"\\n\").",
      },
      {
        code: ['def first_line(path):', '    with open(path) as f:', '        return f.readlines()[0].rstrip("\\n")'].join('\n'),
        why: 'An empty file has no lines, so readlines()[0] stops with an IndexError. readline() gives "" at the end of a file instead.',
      },
    ],
    hints: {
      syntax: '`with open(path) as f:` closes the file when the block ends. `f.readline()` reads one line, `"\\n"` included, or `""` if there is none.',
      full: 'Inside `with open(path) as f:`, return `f.readline().rstrip("\\n")`.',
    },
    damageOnFail: LEAK_DAMAGE,
  },
  'leak-2': {
    id: 'leak-2',
    tier: 7,
    bug: 'memoryLeak',
    prompt: 'Return the names in objects that don\'t start with "tmp_", in the same order. The rest is mine, built in one line.',
    entry: { kind: 'function', name: 'still_used' },
    valueTests: [
      { args: [[]], expected: [] },
      { args: [['tmp_cache', 'player', 'tmp_save', 'map']], expected: ['player', 'map'] },
      { args: [['tmp_a', 'tmp_b']], expected: [] },
      { args: [['tmp', 'temp_notes', 'tmp_']], expected: ['tmp', 'temp_notes'] },
      { args: [['old_tmp_x', 'tmp_log', 'my_tmp_']], expected: ['old_tmp_x', 'my_tmp_'] },
    ],
    behaviorChecks: [{ kind: 'usesComprehension', name: 'still_used', why: LOOP_WHY }],
    reference: ['def still_used(objects):', '    return [name for name in objects if not name.startswith("tmp_")]'].join('\n'),
    wrongAnswers: [
      {
        code: [
          'def still_used(objects):',
          '    used = []',
          '    for name in objects:',
          '        if not name.startswith("tmp_"):',
          '            used.append(name)',
          '    return used',
        ].join('\n'),
        why: LOOP_WHY,
      },
      {
        code: ['def still_used(objects):', '    return [name for name in objects if name.startswith("tmp_")]'].join('\n'),
        why: 'This keeps the "tmp_" names and drops the ones still in use. Put not before name.startswith("tmp_") to flip the filter.',
      },
    ],
    hints: {
      syntax: '`name.startswith("tmp_")` is `True` when `name` begins with `"tmp_"`. `[x for x in items if ...]` keeps the items the `if` lets through.',
      full: 'Return `[name for name in objects if not name.startswith("tmp_")]`.',
    },
    damageOnFail: LEAK_DAMAGE,
  },
  'leak-3': {
    id: 'leak-3',
    tier: 7,
    bug: 'memoryLeak',
    prompt: 'My box holds "leak" strings and more boxes, to any depth. Return how many "leak" strings are in it, boxes inside included.',
    entry: { kind: 'function', name: 'count_leaks' },
    valueTests: [
      { args: [[]], expected: 0 },
      { args: [['leak', 'ok', 'leak']], expected: 2 },
      { args: [['leak', ['leak', 'ok']]], expected: 2 },
      { args: [[['leak', ['ok', ['leak', 'leak']]], 'leak']], expected: 4 },
    ],
    behaviorChecks: [{ kind: 'usesRecursion', name: 'count_leaks', why: DEPTH_WHY }],
    reference: [
      'def count_leaks(box):',
      '    total = 0',
      '    for item in box:',
      '        if isinstance(item, list):',
      '            total += count_leaks(item)',
      '        elif item == "leak":',
      '            total += 1',
      '    return total',
    ].join('\n'),
    wrongAnswers: [
      {
        code: [
          'def count_leaks(box):',
          '    total = 0',
          '    for item in box:',
          '        if item == "leak":',
          '            total += 1',
          '    return total',
        ].join('\n'),
        why: 'This only counts the top of the box, so every leak inside an inner box is missed. When an item is a list, count its leaks too.',
      },
      {
        code: [
          'def count_leaks(box):',
          '    total = 0',
          '    for item in box:',
          '        if isinstance(item, list):',
          '            count_leaks(item)',
          '        elif item == "leak":',
          '            total += 1',
          '    return total',
        ].join('\n'),
        why: 'count_leaks(item) counts the inner box, but its answer is thrown away. Add that answer to the total.',
      },
    ],
    hints: {
      syntax: '`isinstance(item, list)` is `True` when `item` is a list. A function can call itself on a smaller part of its input.',
      full: 'Loop over `box`. If an item is a list, add `count_leaks(item)` to a total; if it is `"leak"`, add 1. Return the total.',
    },
    damageOnFail: LEAK_DAMAGE,
  },
}
