/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Turns a row of played cards into the Python text the program panel shows and the runner can compile.
 * Decision: A header's body is exactly the next card, rendered recursively, so chains of headers nest one level each and every program of any length is valid Python. Each line remembers the card that wrote it, so the panel can light up the running line. Nested loops name their variable by depth (i, j, k, then l, m, n) the way real code would, instead of reusing i.
 */
import { DEFAULT_CONDITION } from './cards.ts'
import type { Card, Condition } from './cards.ts'

const INDENT = '    '

// Renders an if condition, leaving out the value for "is not None".
function conditionText(c: Condition): string {
  return c.op === 'is not None' ? `${c.subject} is not None` : `${c.subject} ${c.op} ${c.value ?? 0}`
}

/** One line of the program panel and the card that wrote it; null for the lines a try block adds and for a header's empty pass. */
export interface ProgramLine {
  text: string
  cardUid: string | null
}

/** Loop variable names by how many loops a for card sits inside. */
const LOOP_NAMES = ['i', 'j', 'k', 'l', 'm', 'n']

// Returns the program panel lines for the cards in play order, each tagged with the card that wrote it.
export function programLines(cards: readonly Card[]): ProgramLine[] {
  const lines: ProgramLine[] = []
  let assigned = false
  let loops = 0

  // Renders the card at index i at the given depth and returns the index of the first card it did not use.
  function render(i: number, depth: number): number {
    const card = cards[i]
    const pad = INDENT.repeat(depth)
    // Adds one line written by this card.
    const line = (text: string) => lines.push({ text: pad + text, cardUid: card.uid })
    switch (card.id) {
      case 'print':
        line(assigned ? 'print(x)' : 'print("hit")')
        return i + 1
      case 'assign':
        assigned = true
        line(`x = ${card.value}`)
        return i + 1
      case 'break':
        line('break')
        return i + 1
      case 'squash':
        line('squash()')
        return i + 1
      case 'if':
        line(`if ${conditionText(card.condition ?? DEFAULT_CONDITION)}:`)
        return renderBody(i + 1, depth + 1)
      case 'for': {
        line(`for ${LOOP_NAMES[Math.min(loops, LOOP_NAMES.length - 1)]} in range(${card.repeat}):`)
        loops += 1
        const next = renderBody(i + 1, depth + 1)
        loops -= 1
        return next
      }
      case 'tryExcept': {
        line('try:')
        const next = renderBody(i + 1, depth + 1)
        lines.push({ text: pad + 'except Exception:', cardUid: null }, { text: pad + INDENT + 'pass', cardUid: null })
        return next
      }
    }
  }

  // Renders a header's body: the next card if there is one, otherwise pass.
  function renderBody(i: number, depth: number): number {
    if (i < cards.length) return render(i, depth)
    lines.push({ text: INDENT.repeat(depth) + 'pass', cardUid: null })
    return i
  }

  for (let i = 0; i < cards.length; ) i = render(i, 0)
  return lines
}

// Returns the program panel text for the cards in play order, lines joined by newlines with no trailing newline.
export function programToPython(cards: readonly Card[]): string {
  return programLines(cards).map((l) => l.text).join('\n')
}
