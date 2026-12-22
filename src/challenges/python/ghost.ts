/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.2
 * Intent: The Dangling File Ghost's floor 3 elite typed round: count a file's lines, opening it with a with block so it closes itself.
 * Decision: One challenge, tier 7 (with and files), with a usesWith check that carries the spec's why line, so open() with no close, which gets every value right, is caught by the rule and told why. Each test writes its own file into the round's scratch folder (the working folder), so the args name it by file name. The tests cover an empty file, one line, and three lines with no newline at the end, so counting "\n" characters is off by one. Version 1.1 (stage 5, Task 12 fix round 1): a miss costs 5, down from 7, so floor 3 is hard but not a wall in the balance runs. Version 1.2 (stage 6, Task 11): the hints mark their code with backticks, which the typed screen draws as code, so an expression is never set as prose or wrapped in the middle; the words are otherwise unchanged.
 */
import type { Challenge } from '../types.ts'

/** What a failed test costs on a floor 3 elite. */
const GHOST_DAMAGE = 5

/** Why the Ghost asks for a with block, shown under its failed usesWith rule and given for the open file wrong answer. */
const OPEN_WHY = 'The file is still open when the function returns. A with block closes it for you.'

/** The Dangling File Ghost's typed rounds, keyed by id. */
export const GHOST_CHALLENGES: Record<string, Challenge> = {
  'ghost-lines': {
    id: 'ghost-lines',
    tier: 7,
    bug: 'danglingFileGhost',
    prompt: 'I haunt every file left open. Return how many lines the file at path has, and open it so it closes itself.',
    entry: { kind: 'function', name: 'count_lines' },
    valueTests: [
      { args: ['empty.txt'], expected: 0, files: { 'empty.txt': '' } },
      { args: ['boo.txt'], expected: 1, files: { 'boo.txt': 'boo\n' } },
      { args: ['wail.txt'], expected: 3, files: { 'wail.txt': 'boo\nhiss\nwail' } },
      { args: ['chains.txt'], expected: 2, files: { 'chains.txt': 'rattle\nclank\n' } },
    ],
    behaviorChecks: [{ kind: 'usesWith', why: OPEN_WHY }],
    reference: ['def count_lines(path):', '    with open(path) as f:', '        return len(f.readlines())'].join('\n'),
    wrongAnswers: [
      {
        code: ['def count_lines(path):', '    f = open(path)', '    return len(f.readlines())'].join('\n'),
        why: OPEN_WHY,
      },
      {
        code: ['def count_lines(path):', '    with open(path) as f:', '        return f.read().count("\\n")'].join('\n'),
        why: 'Counting "\\n" misses the last line when the file doesn\'t end with a newline, so three lines count as two. Count the lines with f.readlines().',
      },
    ],
    hints: {
      syntax: '`with open(path) as f:` opens the file as `f` and closes it when the block ends. `f.readlines()` gives a list of its lines.',
      full: 'Inside `with open(path) as f:`, return `len(f.readlines())`.',
    },
    damageOnFail: GHOST_DAMAGE,
  },
}
