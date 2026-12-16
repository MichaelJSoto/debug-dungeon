/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: The bug report card shown after every fight: what the bug did, the one-line fix in real Python, and the concept it teaches.
 * Decision: The design doc calls this card "where the learning sticks", so each fix is a real line of Python a player would write, not a game term, and each concept names the idea in plain words. Tiers match the concept tiers in the design doc: 1 basics, 2 decisions, 3 loops. The Race Condition Rats' report is played as a light joke, as the design asks, and its fix is the line real Python uses to make threads take turns.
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
  /** The concept tier: 1 basics, 2 decisions, 3 loops. */
  tier: 1 | 2 | 3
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
}
