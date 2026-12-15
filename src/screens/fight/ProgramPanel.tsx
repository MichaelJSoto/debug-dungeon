/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Shows this turn's program as the real Python the cards write, lights up the running line during playback, and offers Take back for the last card.
 * Decision: Only the last card can be taken back, which matches how the engine builds a program, so the button names that card's code. On a phone the panel is a strip that shows the newest line and opens on a tap; it opens by itself while a turn plays so the lit line can be seen.
 */
import { useId, useState } from 'react'
import type { ProgramLine } from '../../core/program.ts'
import { Button } from '../../ui/Button.tsx'

// Renders the program panel.
export function ProgramPanel(props: {
  lines: ProgramLine[]
  current: number | null
  takeBackCode: string | null
  playing: boolean
  onTakeBack: () => void
}) {
  const headingId = useId()
  const [open, setOpen] = useState(false)
  const shownOpen = open || props.playing
  const newest = props.lines.length - 1
  return (
    <section className="program" aria-labelledby={headingId} data-open={shownOpen}>
      <div className="program-head">
        <h2 id={headingId}>This turn's program</h2>
        {props.lines.length > 1 && (
          <button type="button" className="program-toggle" aria-expanded={shownOpen} onClick={() => setOpen((o) => !o)}>
            {shownOpen ? 'Show less' : 'Show all'}
          </button>
        )}
      </div>
      {props.lines.length === 0 ? (
        <p className="meta">Play cards to build this turn's program.</p>
      ) : (
        <ol className="program-lines">
          {props.lines.map((line, i) => (
            <li key={i} aria-current={props.current === i ? 'step' : undefined} className={i === newest ? 'newest' : undefined}>
              <code>{line.text}</code>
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
