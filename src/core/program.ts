/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Turns a row of played cards into the Python text the program panel shows and the runner can compile.
 * Decision: A header's body is exactly the next card, rendered recursively, so chains of headers nest one level each and every program of any length is valid Python.
 */
import { DEFAULT_CONDITION } from './cards.ts'
import type { Card, Condition } from './cards.ts'

const INDENT = '    '

// Renders an if condition, leaving out the value for "is not None".
function conditionText(c: Condition): string {
  return c.op === 'is not None' ? `${c.subject} is not None` : `${c.subject} ${c.op} ${c.value ?? 0}`
}

// Returns the program panel text for the cards in play order, lines joined by newlines with no trailing newline.
export function programToPython(cards: readonly Card[]): string {
  const lines: string[] = []
  let assigned = false

  // Renders the card at index i at the given depth and returns the index of the first card it did not use.
  function render(i: number, depth: number): number {
    const card = cards[i]
    const pad = INDENT.repeat(depth)
    switch (card.id) {
      case 'print':
        lines.push(pad + (assigned ? 'print(x)' : 'print("hit")'))
        return i + 1
      case 'assign':
        assigned = true
        lines.push(`${pad}x = ${card.value}`)
        return i + 1
      case 'break':
        lines.push(pad + 'break')
        return i + 1
      case 'squash':
        lines.push(pad + 'squash()')
        return i + 1
      case 'if':
        lines.push(`${pad}if ${conditionText(card.condition ?? DEFAULT_CONDITION)}:`)
        return renderBody(i + 1, depth + 1)
      case 'for':
        lines.push(`${pad}for i in range(${card.repeat}):`)
        return renderBody(i + 1, depth + 1)
      case 'tryExcept': {
        lines.push(pad + 'try:')
        const next = renderBody(i + 1, depth + 1)
        lines.push(pad + 'except Exception:', pad + INDENT + 'pass')
        return next
      }
    }
  }

  // Renders a header's body: the next card if there is one, otherwise pass.
  function renderBody(i: number, depth: number): number {
    if (i < cards.length) return render(i, depth)
    lines.push(INDENT.repeat(depth) + 'pass')
    return i
  }

  for (let i = 0; i < cards.length; ) i = render(i, 0)
  return lines.join('\n')
}
