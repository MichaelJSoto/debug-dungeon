/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: Turns a row of played cards into the Python text the program panel shows and the runner can compile, including a program shoved by the Indentation Imp, the strike() line a saved def adds at the top, and the lines a raise leaves unreached.
 * Decision: A header's body is exactly the next card, rendered recursively, so chains of headers nest one level each and every program of any length is valid Python. Each line remembers the card that wrote it, so the panel can light up the running line. Nested loops name their variable by depth (i, j, k, then l, m, n) the way real code would, instead of reusing i. A shove marks the first header that has a body: it gets pass, and its body is drawn back at the header's own indent, which is exactly how Python would read the shoved program and how the fight engine runs it. The strike() line belongs to no card, so it carries the fixed strike uid and a shove or a null pointer never counts it. Unreached lines keep their text and only gain a flag, so the panel can grey them and the text still compiles. Python refuses a break outside a loop, so a break inside def strike() with no loop of its own is written as a pass with a note, which is also how the engine treats it.
 */
import { DEFAULT_CONDITION, STRIKE_UID, isHeader } from './cards.ts'
import type { Card, Condition } from './cards.ts'

const INDENT = '    '

// Renders an if condition, leaving out the value for "is not None".
function conditionText(c: Condition): string {
  return c.op === 'is not None' ? `${c.subject} is not None` : `${c.subject} ${c.op} ${c.value ?? 0}`
}

/** One line of the program panel and the card that wrote it; null for the lines a try block adds and for a header's empty pass, and the strike uid for a strike() line. */
export interface ProgramLine {
  text: string
  cardUid: string | null
  /** True for a line a raise kept from running; the panel greys it. */
  unreached?: boolean
}

/** Loop variable names by how many loops a for card sits inside. */
const LOOP_NAMES = ['i', 'j', 'k', 'l', 'm', 'n']

/** Options for drawing a program: shove is true while the Indentation Imp's shove is armed; strike is the cards a def saved, which adds a strike() line on top; unreached lists the uids of cards a raise keeps from running. */
export interface ProgramOptions {
  shove?: boolean
  strike?: readonly Card[] | null
  unreached?: readonly string[]
}

/** What a break inside def strike() with no loop of its own is written as. */
const BREAK_IN_DEF = 'pass  # break only works inside a loop'

// Returns the program panel lines for the cards in play order, each tagged with the card that wrote it; a shove moves the first block's body out one level.
export function programLines(cards: readonly Card[], opts: ProgramOptions = {}): ProgramLine[] {
  const lines: ProgramLine[] = []
  const shoved = opts.shove ? cards.findIndex((c, i) => isHeader(c) && i + 1 < cards.length) : -1
  const unreached = new Set(opts.unreached ?? [])
  let assigned = false
  let loops = 0
  /** True while rendering inside def strike() with no loop of its own between. */
  let noLoop = false

  // Adds one line, flagged when the card it belongs to was not reached.
  function push(text: string, cardUid: string | null, grey: boolean): void {
    lines.push(grey ? { text, cardUid, unreached: true } : { text, cardUid })
  }

  // Renders the card at index i at the given depth and returns the index of the first card it did not use.
  function render(i: number, depth: number): number {
    const card = cards[i]
    const pad = INDENT.repeat(depth)
    const grey = unreached.has(card.uid)
    // Adds one line written by this card.
    const line = (text: string) => push(pad + text, card.uid, grey)
    // Renders this header's body one level in; inDefNoLoop says whether a break there would sit in a def with no loop of its own.
    const body = (inDefNoLoop: boolean) => {
      const outer = noLoop
      noLoop = inDefNoLoop
      const next = renderBody(i + 1, depth + 1, grey)
      noLoop = outer
      return next
    }
    switch (card.id) {
      case 'print':
        line(assigned ? 'print(x)' : 'print("hit")')
        return i + 1
      case 'assign':
        assigned = true
        line(`x = ${card.value}`)
        return i + 1
      case 'break':
        line(noLoop ? BREAK_IN_DEF : 'break')
        return i + 1
      case 'raiseInterrupt':
        line('raise KeyboardInterrupt')
        return i + 1
      case 'squash':
        line('squash()')
        return i + 1
      case 'if':
        line(`if ${conditionText(card.condition ?? DEFAULT_CONDITION)}:`)
        return body(noLoop)
      case 'for': {
        line(`for ${LOOP_NAMES[Math.min(loops, LOOP_NAMES.length - 1)]} in range(${card.repeat}):`)
        loops += 1
        const next = body(false)
        loops -= 1
        return next
      }
      case 'forHits':
        line('for h in hits:')
        return body(false)
      case 'tryExcept': {
        line('try:')
        const next = body(noLoop)
        push(pad + 'except Exception:', null, grey)
        push(pad + INDENT + 'pass', null, grey)
        return next
      }
      case 'defStrike':
        line('def strike():')
        return body(true)
    }
  }

  // Renders a header's body: the next card if there is one and the header was not shoved, otherwise pass.
  function renderBody(i: number, depth: number, grey: boolean): number {
    if (i < cards.length && i - 1 !== shoved) return render(i, depth)
    push(INDENT.repeat(depth) + 'pass', null, grey)
    return i
  }

  if (opts.strike != null) lines.push({ text: 'strike()', cardUid: STRIKE_UID })
  for (let i = 0; i < cards.length; ) i = render(i, 0)
  return lines
}

// Returns the program panel text for the cards in play order, lines joined by newlines with no trailing newline.
export function programToPython(cards: readonly Card[], opts: ProgramOptions = {}): string {
  return programLines(cards, opts).map((l) => l.text).join('\n')
}
