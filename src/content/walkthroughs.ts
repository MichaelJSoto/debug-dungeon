/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.4
 * Intent: The senior dev's walkthroughs: for each concept tier, a short worked example that builds one small program a step at a time, saying why each new line is there, and ends on what it prints.
 * Decision: Only the walkthrough panel imports this file, and only with the typed screen, so the first screen never downloads these words; the build check lists every step's words among the game's words to keep it that way. Each example solves a small office problem that no typed round uses, and a Pyodide test runs every step and every final program against every typed round, so no walkthrough is an answer. A step stores the whole example so far, so the panel shows it as is, with the lines that step added or edited marked by number; lines are only ever added or edited in place, never moved, so a reader's eye stays put. A step adds one or two lines of work, plus any line that only opens a block, since a block can't run empty and a try can't run without its except, and every step runs on its own. Code is written for a phone, as on The Repo's reference cards: at most 24 characters a line, and every print carries a comment with exactly what it prints, joined with ", " when it runs more than once. Every print runs, so a branch sets a name and one print at the end shows it, and no comment promises a line that never prints. Tier 7 (Deeper) teaches three ideas, so it has three parts in the order its rules are numbered in TIER_7_PARTS, and its with part writes its own small file before reading it back, since a walkthrough runs with no challenge files. The words are the senior dev's: patient, a little dry, never "simply" or "just", and the last step of each part points at the output. Version 1.1 (stage 6, Task 3 fix round 1): Tier 3 no longer counts floors 1 to 5 with range(1, 6), which was the Off-by-One Spider's answer with a new name; it counts floors 2 to 8 with range(2, 9), then loops straight over a list of coffee pots and leaves with break at the first one with coffee, since the Logic Bomb's rounds loop over a list and one turns on break, and continue, which no round needs, is gone. Tier 7's recursion now builds a cup pyramid's total from its own call's answer, because every tier 7 recursion round adds up what its self call hands back, and the step before that names the call's answer without using it yet so the last step shows why it matters. Tier 6's guard checks for a desk past 50, since checking for a number below 0 matched a line of the Logic Bomb's answer. A unit test now writes every walkthrough line and every round's reference line the same way and fails on any line they share. Version 1.2 (stage 6, Task 5): TIER_7_PARTS holds no words, so it lives with the rule that opens a round's walkthrough and this file passes it on, leaving one list. Version 1.3 (stage 6, final review): three steps' words now say what their code does: tier 3's floor counter is a counter that starts at 0, tier 5's secs outside steep is a separate variable that only shares its name, and tier 6's guard sentence says a desk past 50 would be off. Version 1.4 (stage 7): the code in a step's words sits between backticks, so it is set as code; the words are unchanged.
 */
import type { Tier } from './reference.ts'

/** One step: the whole example so far, the 1-based lines this step added or edited, and why they are there in one or two sentences, its code between backticks. */
export interface WalkthroughStep {
  code: string
  newLines: number[]
  say: string
}

/** One worked example: a short name for its idea (shown on tier 7's part tabs), its steps, and exactly what the final code prints, one printed line per line with no newline at the end. */
export interface WalkthroughPart {
  idea: string
  steps: WalkthroughStep[]
  output: string
}

/** A tier's walkthrough: one part for tiers 1 to 6, three for tier 7. */
export interface Walkthrough {
  tier: Tier
  parts: WalkthroughPart[]
}

/** Which of tier 7's parts teaches each tier 7 rule, kept with the rule that opens a round's walkthrough. */
export { TIER_7_PARTS } from '../core/walkthroughRule.ts'

// Joins code lines into one block of code.
function code(...lines: string[]): string {
  return lines.join('\n')
}

/** The walkthrough for every tier. */
export const WALKTHROUGHS: Record<Tier, Walkthrough> = {
  1: {
    tier: 1,
    parts: [
      {
        idea: 'Variables',
        steps: [
          {
            code: code('mugs = 3', 'print(mugs)  # 3'),
            newLines: [1, 2],
            say: "Let's count the mugs on your desk. `mugs = 3` gives the value 3 a name, and `print` shows it so you can check.",
          },
          {
            code: code('mugs = 3', 'print(mugs)  # 3', 'mugs = mugs + 2', 'print(mugs)  # 5'),
            newLines: [3, 4],
            say: 'Someone brings two more. The right side runs first, so Python reads 3, adds 2 and stores 5 back under the same name.',
          },
          {
            code: code('mugs = 3', 'print(mugs)  # 3', 'mugs = mugs + 2', 'print(mugs)  # 5', 'label = str(mugs)', 'print(label + "0")  # 50'),
            newLines: [5, 6],
            say: '`str()` turns the number 5 into the text `"5"`. Adding texts glues them end to end, so `"5" + "0"` is `"50"`, not a sum.',
          },
          {
            code: code('mugs = 3', 'print(mugs)  # 3', 'mugs = mugs + 2', 'print(mugs)  # 5', 'label = str(mugs)', 'print(label + "0")  # 50', 'print(mugs == 5)  # True'),
            newLines: [7],
            say: 'Two equals signs ask a question and answer `True` or `False`. One equals sign stores a value; two compare.',
          },
          {
            code: code(
              'mugs = 3',
              'print(mugs)  # 3',
              'mugs = mugs + 2',
              'print(mugs)  # 5',
              'label = str(mugs)',
              'print(label + "0")  # 50',
              'print(mugs == 5)  # True',
              'back = int(label)',
              'print(back + 1)  # 6',
            ),
            newLines: [8, 9],
            say: '`int()` turns the text back into a number, so `+` adds again. The output shows each `print` in order: 3, 5, 50, True and 6.',
          },
        ],
        output: code('3', '5', '50', 'True', '6'),
      },
    ],
  },
  2: {
    tier: 2,
    parts: [
      {
        idea: 'Branches',
        steps: [
          {
            code: code('badge = None', 'hour = 20'),
            newLines: [1, 2],
            say: "You're leaving late and left your badge at home. `None` is Python's word for nothing here, which isn't the same as 0 or empty text.",
          },
          {
            code: code('badge = None', 'hour = 20', 'if badge is not None:', '    reply = "come in"'),
            newLines: [3, 4],
            say: "`is not None` asks whether a badge exists at all. The indented line runs only when that's `True`, so right now Python skips it.",
          },
          {
            code: code('badge = None', 'hour = 20', 'if badge is not None:', '    reply = "come in"', 'elif hour > 18:', '    reply = "go home"'),
            newLines: [5, 6],
            say: '`elif` gets checked only when everything above it was `False`. Python stops at the first branch that matches, so order matters.',
          },
          {
            code: code('badge = None', 'hour = 20', 'if badge is not None:', '    reply = "come in"', 'elif hour > 18:', '    reply = "go home"', 'else:', '    reply = "show badge"'),
            newLines: [7, 8],
            say: '`else` catches whatever the checks above missed, so `reply` always gets a value. That way the `print` below never meets a missing name.',
          },
          {
            code: code(
              'badge = None',
              'hour = 20',
              'if badge is not None:',
              '    reply = "come in"',
              'elif hour > 18:',
              '    reply = "go home"',
              'else:',
              '    reply = "show badge"',
              'print(reply)  # go home',
            ),
            newLines: [9],
            say: 'No badge, and 20 is past 18, so the `elif` branch wins. The output shows go home.',
          },
        ],
        output: 'go home',
      },
    ],
  },
  3: {
    tier: 3,
    parts: [
      {
        idea: 'Loops',
        steps: [
          {
            code: code('floors = 0', 'for n in range(2, 9):', '    floors = floors + 1'),
            newLines: [1, 2, 3],
            say: 'Walk up the stairs from floor 2 to floor 8 with a counter that starts at 0. `range(2, 9)` gives 2 to 8, since the end is one past the last number.',
          },
          {
            code: code('floors = 0', 'for n in range(2, 9):', '    floors = floors + 1', 'print(floors)  # 7'),
            newLines: [4],
            say: "The `print` isn't indented, so it runs once, after the loop. Floors 2 to 8 make 7, one more than 8 minus 2, which is where off-by-one slips hide.",
          },
          {
            code: code('floors = 0', 'for n in range(2, 9):', '    floors = floors + 1', 'print(floors)  # 7', 'pots = [0, 4, 9]', 'for c in pots:', '    print(c)  # 0, 4, 9'),
            newLines: [5, 6, 7],
            say: 'Floor 8 has three coffee pots, holding 0, 4 and 9 cups. A `for` loop over a list hands you each item in turn, so `c` is 0, then 4, then 9.',
          },
          {
            code: code(
              'floors = 0',
              'for n in range(2, 9):',
              '    floors = floors + 1',
              'print(floors)  # 7',
              'pots = [0, 4, 9]',
              'for c in pots:',
              '    print(c)  # 0, 4',
              '    if c > 0:',
              '        break',
            ),
            newLines: [7, 8, 9],
            say: 'One pot with coffee is enough, and `break` leaves the loop the moment it finds one, so 9 never gets a look. The output shows 7, then the pots it checked: 0 and 4.',
          },
        ],
        output: code('7', '0', '4'),
      },
    ],
  },
  4: {
    tier: 4,
    parts: [
      {
        idea: 'Lists',
        steps: [
          {
            code: code('tix = [7, 3, 9]', 'print(tix[0])  # 7'),
            newLines: [1, 2],
            say: 'Here is your ticket queue, by ticket number. A list keeps items in order inside square brackets, and positions count from 0, so `tix[0]` is the first.',
          },
          {
            code: code('tix = [7, 3, 9]', 'print(tix[0])  # 7', 'tix.append(4)', 'print(len(tix))  # 4'),
            newLines: [3, 4],
            say: '`append` adds a ticket to the end of the list. `len` counts the items, and the new ticket makes four.',
          },
          {
            code: code('tix = [7, 3, 9]', 'print(tix[0])  # 7', 'tix.append(4)', 'print(len(tix))  # 4', 'print(tix[:2])  # [7, 3]'),
            newLines: [5],
            say: 'A slice cuts out a piece as a new list. `tix[:2]` runs from the start up to, but not including, position 2.',
          },
          {
            code: code('tix = [7, 3, 9]', 'print(tix[0])  # 7', 'tix.append(4)', 'print(len(tix))  # 4', 'print(tix[:2])  # [7, 3]', 'owner = {7: "Ada"}', 'print(owner[7])  # Ada'),
            newLines: [6, 7],
            say: 'A dictionary finds a value by its key, so `owner[7]` means ticket 7, not position 7. The output shows all four prints in order.',
          },
        ],
        output: code('7', '4', '[7, 3]', 'Ada'),
      },
    ],
  },
  5: {
    tier: 5,
    parts: [
      {
        idea: 'Functions',
        steps: [
          {
            code: code('def steep(mins):', '    return mins * 60'),
            newLines: [1, 2],
            say: 'Tea timers want seconds, so `def` makes a reusable recipe called `steep`, and `mins` is a blank each call fills in. `return` hands the answer back to whoever asked.',
          },
          {
            code: code('def steep(mins):', '    return mins * 60', 'print(steep(3))  # 180'),
            newLines: [3],
            say: 'Calling `steep(3)` fills `mins` with 3 and runs the body. The answer, 180 seconds, lands right where the call was.',
          },
          {
            code: code('def steep(mins):', '    secs = mins * 60', '    return secs', 'print(steep(3))  # 180'),
            newLines: [2, 3],
            say: 'Giving the answer a name inside the function makes it easier to read. `secs` only exists while `steep` is running.',
          },
          {
            code: code('secs = 0', 'def steep(mins):', '    secs = mins * 60', '    return secs', 'print(steep(3))  # 180', 'print(secs)  # 0'),
            newLines: [1, 6],
            say: 'This `secs` outside is a separate variable that shares its name, since each function keeps its own names. So the output ends with 0, not 180.',
          },
        ],
        output: code('180', '0'),
      },
    ],
  },
  6: {
    tier: 6,
    parts: [
      {
        idea: 'Errors',
        steps: [
          {
            code: code('desks = {"Ada": 4}', 'print(desks["Ada"])  # 4'),
            newLines: [1, 2],
            say: "The seating chart lists Ada at desk 4, so this lookup works. You're new, though, and the chart doesn't list you yet.",
          },
          {
            code: code('desks = {"Ada": 4}', 'print(desks["Ada"])  # 4', 'try:', '    spot = desks["Me"]', 'except KeyError:', '    spot = 0'),
            newLines: [3, 4, 5, 6],
            say: 'On its own, `desks["Me"]` would stop the program with a `KeyError`, named on the last line of its traceback. `try` runs the risky line, and `except` catches that one error and sets `spot` to 0.',
          },
          {
            code: code('desks = {"Ada": 4}', 'print(desks["Ada"])  # 4', 'try:', '    spot = desks["Me"]', 'except KeyError:', '    spot = 0', 'if spot > 50:', '    raise ValueError'),
            newLines: [7, 8],
            say: '`raise` lets your own code stop with an error when something is truly off. This floor has 50 desks, so a desk past 50 would be off, and this guard waits quietly.',
          },
          {
            code: code(
              'desks = {"Ada": 4}',
              'print(desks["Ada"])  # 4',
              'try:',
              '    spot = desks["Me"]',
              'except KeyError:',
              '    spot = 0',
              'if spot > 50:',
              '    raise ValueError',
              'print(spot)  # 0',
            ),
            newLines: [9],
            say: 'No crash, and the guard never fired, so the program reaches the end. The output shows 4, then 0 until you get a real desk.',
          },
        ],
        output: code('4', '0'),
      },
    ],
  },
  7: {
    tier: 7,
    parts: [
      {
        idea: 'Recursion',
        steps: [
          {
            code: code('def cups(n):', '    return n', 'print(cups(4))  # 4'),
            newLines: [1, 2, 3],
            say: 'Stack paper cups in a pyramid: 4 on the bottom row, 3 on those, and so on up to 1. Start with a function that counts only the bottom row of `n` cups.',
          },
          {
            code: code('def cups(n):', '    if n == 0:', '        return 0', '    return n', 'print(cups(4))  # 4'),
            newLines: [2, 3],
            say: "Before a function calls itself, give it a base case: the point where it stops. A pyramid with no rows holds 0 cups, so that's ours.",
          },
          {
            code: code('def cups(n):', '    if n == 0:', '        return 0', '    rest = cups(n - 1)', '    return n', 'print(cups(4))  # 4'),
            newLines: [4],
            say: '`cups(n - 1)` counts the smaller pyramid sitting on top, all the way down to the base case. Its answer comes back as `rest`, but nothing uses `rest` yet, so the `print` still shows 4.',
          },
          {
            code: code('def cups(n):', '    if n == 0:', '        return 0', '    rest = cups(n - 1)', '    return n + rest', 'print(cups(4))  # 10'),
            newLines: [5, 6],
            say: 'Each call adds its own row to what the smaller pyramid handed back, so the answers build up on the way out. The output shows 10, which is 4 + 3 + 2 + 1.',
          },
        ],
        output: '10',
      },
      {
        idea: 'Comprehensions',
        steps: [
          {
            code: code('teas = [60, 20, 75]', 'hot = [t for t in teas]'),
            newLines: [1, 2],
            say: 'Three cups of tea, and we want the hot ones. A comprehension builds a new list from an old one in one line: read it as `t`, for each `t` in `teas`.',
          },
          {
            code: code('teas = [60, 20, 75]', 'hot = [t for t in teas', '       if t > 50]'),
            newLines: [2, 3],
            say: 'An `if` at the end keeps only the items that pass it. A list may carry on to the next line while its bracket is open, which keeps a long one readable.',
          },
          {
            code: code('teas = [60, 20, 75]', 'hot = [t for t in teas', '       if t > 50]', 'print(hot)  # [60, 75]'),
            newLines: [4],
            say: 'Only the cups over 50 made it, in their original order, and `teas` is unchanged. The output shows `[60, 75]`.',
          },
        ],
        output: '[60, 75]',
      },
      {
        idea: 'with blocks',
        steps: [
          {
            code: code('p = "memo.txt"', 'with open(p, "w") as f:', '    f.write("back at 9")'),
            newLines: [1, 2, 3],
            say: 'Leave a note for the night shift. `open(p, "w")` makes a file to write in, and `with` keeps it open only for the indented block.',
          },
          {
            code: code('p = "memo.txt"', 'with open(p, "w") as f:', '    f.write("back at 9")', 'with open(p) as f:', '    note = f.read()'),
            newLines: [4, 5],
            say: 'Opening it again without `"w"` reads it instead. `f.read()` hands back the whole file as one piece of text.',
          },
          {
            code: code('p = "memo.txt"', 'with open(p, "w") as f:', '    f.write("back at 9")', 'with open(p) as f:', '    note = f.read()', 'print(note)  # back at 9', 'print(f.closed)  # True'),
            newLines: [6, 7],
            say: 'The note came back as written, and `f.closed` is `True` because the `with` block closed the file when it ended. The output shows both.',
          },
        ],
        output: code('back at 9', 'True'),
      },
    ],
  },
}
