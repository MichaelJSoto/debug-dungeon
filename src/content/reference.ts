/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.2
 * Intent: The Repo's reference cards: for each concept tier, its name, its concepts in one sentence and one short example in real Python, plus every bug a player can beat to prove the tier.
 * Decision: Only The Repo's lazy part imports this file, so the first screen never downloads it. Names come from TIER_NAMES so every screen calls a tier the same thing. Examples are written for a phone: at most 24 characters a line, so they fit 360 pixels at the base text size, and every print carries a comment with exactly what it prints (one line each, joined with ", " for a loop), which a Pyodide test runs and checks. Tier 1 is proved only by finishing the first day, so its prover names the first day's Logic Bomb; the other tiers name every typed bug whose round proves them, read from the challenge data: the Logic Bomb's later rounds prove loops beside the floor 1 spider, and the Hydra proves lists, functions and errors beside the floor 2 elite for each, since an elite is one of three picked by seed and a player may never meet it. Version 1.2 (stage 5, Task 7): tier 7 (Deeper) teaches three ideas, so its example is three short ones split by blank lines, in the order its sentence names them, each under a one-line comment that names its idea so a reader can find it at a glance: a function with a base case that calls itself, a comprehension that builds a list from a list, and a with block whose file reports itself closed once the block ends. Each still keeps to 24 characters a line, with exactly what each print prints in its comment, and the file is opened for writing so the example runs anywhere. Every floor 3 typed bug proves tier 7, so its dashed card names all four.
 */
import { TIER_NAMES } from '../screens/between/words.ts'

/** A concept tier, 1 to 7. */
export type Tier = 1 | 2 | 3 | 4 | 5 | 6 | 7

/** One reference card: the tier's name, its concepts in a sentence, and a short example in real Python. */
export interface ReferenceCard {
  name: string
  concepts: string
  example: string
}

/** The seven tiers in order. */
export const TIERS: readonly Tier[] = [1, 2, 3, 4, 5, 6, 7]

/** The reference card for every tier. */
export const REFERENCE_CARDS: Record<Tier, ReferenceCard> = {
  1: {
    name: TIER_NAMES[1],
    concepts: 'A variable is a name for a value, print shows it, and a name has to be set before you use it.',
    example: ['x = 5', 'print(x)  # 5', 'x = x + 2', 'print(x)  # 7', 'name = "Ada"', 'print(name)  # Ada'].join('\n'),
  },
  2: {
    name: TIER_NAMES[2],
    concepts: 'An if picks which block runs, elif and else cover the other cases, and the indent decides what is inside a block.',
    example: ['hp = 8', 'if hp < 5:', '    print("low")', 'elif hp < 10:', '    print("ok")  # ok', 'else:', '    print("full")'].join('\n'),
  },
  3: {
    name: TIER_NAMES[3],
    concepts: 'A for loop runs its block once for each item, range(3) counts 0, 1 and 2, and break gives a loop its way out.',
    example: ['for i in range(3):', '    print(i)  # 0, 1, 2', 'while True:', '    print("out")  # out', '    break'].join('\n'),
  },
  4: {
    name: TIER_NAMES[4],
    concepts: 'A list keeps items in order and counts from 0, so the last item sits at len minus 1, which Python also writes as -1.',
    example: ['eggs = [3, 1, 4]', 'print(eggs[0])  # 3', 'print(eggs[-1])  # 4', 'eggs.append(5)', 'print(len(eggs))  # 4'].join('\n'),
  },
  5: {
    name: TIER_NAMES[5],
    concepts: 'A def names a block you can call again, return hands back its answer, and names made inside it stay inside it.',
    example: ['def grow(size):', '    size = size + 1', '    return size', '', 'vine = 2', 'print(grow(vine))  # 3', 'print(vine)  # 2'].join('\n'),
  },
  6: {
    name: TIER_NAMES[6],
    concepts: "Python raises an error when a line can't work, and try with except gives your code a plan for when that happens.",
    example: ['text = "twelve"', 'try:', '    flies = int(text)', 'except ValueError:', '    flies = 0', 'print(flies)  # 0'].join('\n'),
  },
  7: {
    name: TIER_NAMES[7],
    concepts: 'A function that calls itself needs a base case to stop, a comprehension builds a list from another list in one line, and a with block closes what it opened however the block ends.',
    example: [
      '# a base case stops it',
      'def go(n):',
      '    if n == 0: return 0',
      '    return n + go(n - 1)',
      'print(go(3))  # 6',
      '',
      '# a list from a list',
      'hp = [3, 0, 5]',
      'up = [h * 2 for h in hp]',
      'print(sum(up))  # 16',
      '',
      '# with closes the file',
      'p = "note.txt"',
      'with open(p, "w") as f:',
      '    f.write("hi")',
      'print(f.closed)  # True',
    ].join('\n'),
  },
}

/** Every bug to beat to prove each tier, as the dashed card names them after "Prove this by beating". */
export const TIER_PROVER: Record<Tier, string> = {
  1: 'the Logic Bomb on your first day',
  2: 'the Logic Bomb',
  3: 'the Off-by-One Spider on floor 1 or the Logic Bomb',
  4: 'the Off-by-One Spider on floor 2 or the Spaghetti Code Hydra',
  5: 'Scope Creep or the Spaghetti Code Hydra',
  6: 'the Type Error Toad or the Spaghetti Code Hydra',
  7: 'the Recursion Wraith, the Boilerplate Golem, the Dangling File Ghost or the Memory Leak',
}

