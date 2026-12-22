/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.5
 * Intent: Shows this turn's program as the real Python the cards write, lights up the running line during playback, greys the lines a raise keeps from running, and offers Take back for the last card.
 * Decision: Only the last card can be taken back, which matches how the engine builds a program, so the button names that card's code. On a phone the panel is a strip that shows the newest line and opens on a tap; it opens by itself while a turn plays so the lit line can be seen. An armed null pointer is warned about here, above the lines, because the bug's header has already moved on to its next move by the turn the null pointer hits, and this is where the player's first card lands. A greyed line also says "never runs" to screen readers, so the meaning is never in the color alone. Version 1.3 (stage 5): an armed Vanish is warned about in the same place and for the same reason: its prints are in this program, and the header has moved on to the Heisenbug's attack. Version 1.4 (stage 5, Task 6): vanished is required like nullPointed, so no screen can leave the warning out by forgetting to pass it. Version 1.5 (stage 6, Task 11): the folded strip once showed only the last line, so a for card played last read as a bare pass and a print in a loop lost its loop. It now keeps the newest card's line together with the headers that hold it and a header's own empty body, chosen by foldKeeps from the lines' indentation. Each line carries its real number, so a folded line keeps the number it has in the whole program, and the toggle says how many lines the whole program has.
 */
import { useId, useState } from 'react'
import { STRIKE_UID } from '../../core/cards.ts'
import type { ProgramLine } from '../../core/program.ts'
import { Button } from '../../ui/Button.tsx'
import { IntentIcon } from './BugHeader.tsx'

/** What the panel says on the turn a null pointer hits: what it does, then the way around it. */
export const NULL_POINT_WARNING = 'Null pointer: your first card does nothing this turn. Start with if x is not None to guard against it.'

/** What the panel says on the turn a Vanish hits: which cards miss, and what still lands. */
export const VANISH_WARNING = "Vanish: print cards in this program miss. Damage that doesn't print still lands."

// Returns how many spaces a program line starts with.
function indentOf(text: string): number {
  return text.length - text.trimStart().length
}

// Returns the indexes of the lines a folded panel keeps: the running line during playback, otherwise the newest card's own line, together with the headers that hold it and, when it is a header, the empty body under it.
export function foldKeeps(lines: readonly ProgramLine[], current: number | null): Set<number> {
  const keep = new Set<number>()
  if (lines.length === 0) return keep
  let focus = current ?? lines.length - 1
  if (current === null) {
    const newest = lines.findLastIndex((l) => l.cardUid !== null && l.cardUid !== STRIKE_UID)
    if (newest !== -1) focus = newest
  }
  keep.add(focus)
  let depth = indentOf(lines[focus].text)
  for (let i = focus - 1; i >= 0 && depth > 0; i -= 1) {
    const d = indentOf(lines[i].text)
    if (d < depth) {
      keep.add(i)
      depth = d
    }
  }
  if (current === null) {
    const own = indentOf(lines[focus].text)
    for (let i = focus + 1; i < lines.length && indentOf(lines[i].text) > own; i += 1) keep.add(i)
  }
  return keep
}

// Renders the program panel.
export function ProgramPanel(props: {
  lines: ProgramLine[]
  current: number | null
  takeBackCode: string | null
  playing: boolean
  /** True on the turn whose first card a null pointer stops. */
  nullPointed: boolean
  /** True on the turn whose prints a Vanish makes miss. */
  vanished: boolean
  onTakeBack: () => void
}) {
  const headingId = useId()
  const [open, setOpen] = useState(false)
  const shownOpen = open || props.playing
  const keeps = foldKeeps(props.lines, props.current)
  return (
    <section className="program" aria-labelledby={headingId} data-open={shownOpen}>
      <div className="program-head">
        <h2 id={headingId}>This turn's program</h2>
        {keeps.size < props.lines.length && (
          <button type="button" className="program-toggle" aria-expanded={shownOpen} onClick={() => setOpen((o) => !o)}>
            {shownOpen ? 'Show less' : `Show all ${props.lines.length} lines`}
          </button>
        )}
      </div>
      {props.nullPointed && (
        <p className="program-warning">
          <IntentIcon kind="nullPoint" />
          <span>{NULL_POINT_WARNING}</span>
        </p>
      )}
      {props.vanished && (
        <p className="program-warning">
          <IntentIcon kind="vanish" />
          <span>{VANISH_WARNING}</span>
        </p>
      )}
      {props.lines.length === 0 ? (
        <p className="meta">Play cards to build this turn's program.</p>
      ) : (
        <ol className="program-lines">
          {props.lines.map((line, i) => (
            <li
              key={i}
              value={i + 1}
              aria-current={props.current === i ? 'step' : undefined}
              data-fold={keeps.has(i) ? undefined : 'out'}
              data-unreached={line.unreached || undefined}
            >
              <code>{line.text}</code>
              {line.unreached && <span className="visually-hidden">, never runs</span>}
            </li>
          ))}
        </ol>
      )}
      {props.takeBackCode !== null && (
        <Button variant="quiet" aria-disabled={props.playing || undefined} onClick={props.onTakeBack}>
          Take back {props.takeBackCode}
        </Button>
      )}
    </section>
  )
}
