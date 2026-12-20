/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.6
 * Intent: The bug report card shown after every fight: what the bug did, the one-line fix in real Python, and the concept it teaches.
 * Decision: The design doc calls this card "where the learning sticks", so each fix is a real line of Python a player would write, not a game term, and each concept names the idea in plain words. Tiers match the concept tiers in the design doc: 1 basics, 2 decisions, 3 loops on floor 1, then 4 collections, 5 functions, 6 errors on floor 2. The Race Condition Rats' report is played as a light joke, as the design asks, and its fix is the line real Python uses to make threads take turns. The floor 2 spider has its own list-version card at tier 4 (spec call 15). Like the Logic Bomb, the Hydra tests several tiers but its card names the one its joke is about: copied code is how spaghetti starts (head 2 copies bite's doubling instead of calling it), so its fix calls a function and its tier is 5. Version 1.4 (stage 5): floor 3's tier 7 (recursion, comprehensions and with) starts with its two card bugs. The Ogre's plates are a call stack with no base case, so its fix is the base case line, indented as it sits inside a recursive function. The Heisenbug is played as a light joke, as the design asks: it hides from print, so its fix checks a value with assert instead of printing it. Version 1.5 (stage 5, Task 7): floor 3's typed bugs get their cards, all at tier 7. The Wraith's fix is the base case its challenge needs, indented as it sits inside copies(); the Golem's is the one-line comprehension that replaces its five lines; the Ghost's is the with header that closes its file. The Memory Leak tests all three ideas, so its concept names all three, and its fix is the with line, since closing what you open is the leak's joke. Version 1.6 (stage 5, Task 11): the Golem's fix is the comprehension its room teaches, in the reference's names, and the Memory Leak's fix shows its recursive count (the line inside count_leaks's loop that reaches every box), so it no longer repeats the Dangling File Ghost's with line.
 */
import type { AnyBugId } from '../core/bugs.ts'

/** One bug's report card content. */
export interface BugReport {
  /** What the bug did, in one or two plain sentences. */
  whatItDid: string
  /** The fix, as one line of real Python. */
  fix: string
  /** The concept, in a few words. */
  concept: string
  /** The concept tier: 1 basics, 2 decisions, 3 loops, 4 collections, 5 functions, 6 errors, 7 deeper (recursion, comprehensions and with). */
  tier: 1 | 2 | 3 | 4 | 5 | 6 | 7
}

/** The report for every bug, card and typed. */
export const BUG_REPORTS: Record<AnyBugId, BugReport> = {
  nullPointerBeetle: {
    whatItDid: 'It pointed your code at nothing, so the first card had nothing to work with. Real code crashes the same way when a value is None.',
    fix: 'if x is not None:',
    concept: 'Checking for None before you use a value',
    tier: 2,
  },
  syntaxSlug: {
    whatItDid: 'It slimed a card so Python could not read it. A missing colon or a stray bracket does the same thing to real code.',
    fix: 'if bug.hp < 10:',
    concept: 'Syntax: colons, brackets and indents',
    tier: 1,
  },
  typoTermite: {
    whatItDid: 'It renamed x, so print(x) asked for a name that no longer existed. Python calls that a NameError.',
    fix: 'x = 5',
    concept: 'Variables and NameError',
    tier: 1,
  },
  infiniteLoopMoth: {
    whatItDid: 'It looped forever, healing each lap. A loop with no way out never ends.',
    fix: 'break',
    concept: 'Giving a loop a way out',
    tier: 3,
  },
  indentationImp: {
    whatItDid: 'It shoved your first block out of line, so the card under the header ran once, on its own. In Python the indent is the only thing that puts a line inside a block.',
    fix: '    print("hit")  # indented under the for',
    concept: "Python's whitespace decides what is inside a block",
    tier: 2,
  },
  raceConditionRats: {
    whatItDid: 'Two rats shared one turn and argued over who went first. Sometimes the bite landed first, sometimes the gnaw, and the result changed with the order. That is a race condition, only with more whiskers.',
    fix: 'with lock:  # one rat at a time',
    concept: "Code that runs in an order you can't control has to work in every order",
    tier: 3,
  },
  offByOneSpider: {
    whatItDid: 'It counted from the wrong place and stopped one short. range() stops just before its end number.',
    fix: 'for i in range(1, 6):',
    concept: 'range() and off-by-one errors',
    tier: 3,
  },
  logicBomb: {
    whatItDid: 'It wired three traps together: a choice, a count and a stop. Each one needed a decision or a loop that went exactly as far as it should.',
    fix: 'if wire < 0:',
    concept: 'Decisions and loops working together',
    tier: 2,
  },
  typeErrorToad: {
    whatItDid: 'It kept its flies as text and tried to add a number to them, which Python refuses with a TypeError. int() fixes that, until the text says "lots" and int() raises a ValueError instead.',
    fix: 'except ValueError:',
    concept: 'Catching the error you expect with try and except',
    tier: 6,
  },
  scopeCreep: {
    whatItDid: 'It reached outside its own function to change things that were never handed to it. A function that only uses its arguments and hands back its answer with return stays inside its box.',
    fix: 'return size + step',
    concept: 'Functions take arguments and return an answer',
    tier: 5,
  },
  spiderEggs: {
    whatItDid: 'It reached for eggs[len(eggs)], one past the end of the nest. A nest of 3 eggs has the indexes 0, 1 and 2, so that reach raised an IndexError.',
    fix: 'return eggs[-1]',
    concept: 'List indexes start at 0, and -1 is the last item',
    tier: 4,
  },
  spaghettiHydra: {
    whatItDid: "Its three heads were knotted together: a list full of knots, a doubling copied instead of called, and text that wasn't always a number. Each head came loose once one idea sat in one place.",
    fix: "total += bite(power)  # call it, don't copy it",
    concept: 'Lists, functions and errors working together',
    tier: 5,
  },
  stackOverflowOgre: {
    whatItDid: 'It piled plate after plate on you and then let the whole stack fall at once. A function that calls itself with no base case does the same: every call waits on the next one until Python runs out of room and the stack falls over.',
    fix: '    if n == 0: return  # the base case stops the pile',
    concept: 'Recursion needs a base case, or calls pile up until the stack falls over',
    tier: 7,
  },
  heisenbug: {
    whatItDid: "It vanished every time you printed to look at it, then came back the moment you stopped looking. Real Heisenbugs hide when you add print lines to find them. Rude, but very on brand for a bug named after a physicist.",
    fix: "assert bug.hp >= 0  # check the value, don't just look at it",
    concept: 'Some bugs change when you watch them. Reason about the values instead of only printing them',
    tier: 7,
  },
  recursionWraith: {
    whatItDid: 'Every hit split it into a smaller copy, and nothing told the copies when to stop. A function that calls itself works the same way: it needs a base case, a size small enough to answer straight away, or the calls never end.',
    fix: '    if size <= 1: return 1  # the base case',
    concept: 'Recursion: a function that calls itself needs a base case',
    tier: 7,
  },
  boilerplateGolem: {
    whatItDid: 'It was five lines stacked up to say one thing: make a list, loop, check, add, hand it back. A list comprehension says all of that in one line, and the Golem has nothing left to stand on.',
    fix: 'return [part.upper() for part in parts if part != ""]',
    concept: 'A list comprehension builds a new list from another one in one line',
    tier: 7,
  },
  danglingFileGhost: {
    whatItDid: 'It haunted every file that was opened and never closed. A with block closes its file when the block ends, even if the code inside it fails, so there is nothing left open to haunt.',
    fix: 'with open(path) as f:',
    concept: 'A with block closes what it opened, however the block ends',
    tier: 7,
  },
  memoryLeak: {
    whatItDid: 'It rose with everything left open: a file, a list of objects nobody used, a box inside a box. Closing files with with, keeping only what you need, and a recursive count that reaches every level drained it.',
    fix: 'total += count_leaks(item)  # count the boxes inside too',
    concept: 'Cleaning up after your code: with blocks, comprehensions and recursion',
    tier: 7,
  },
}
