/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.2
 * Intent: The Rubber Duck's note on a failed typed round: a sticky note with the Duck's sketch, then the line Python stopped on quoted from the player's own code with its line number, the longer explanation, the first test missed, and the known mistake the run matches, in that order and only the parts that apply.
 * Decision: The typed screen loads this file only once Ask the duck is in view, so the Duck's words, its fingerprints file and its sketch never reach the first screen or a typed room where nobody fails. The fingerprints are read as text and parsed, which needs no change to the TypeScript settings. The screen passes the code that produced the result, kept when Run code was pressed, so the quote is the line that failed even after the player edits. The note is a labelled complementary region whose heading takes focus when it opens from a press, since the button that opened it is gone; a note that was already open never pulls focus. The quote is a figure with its line number as the caption, in the code font, and keeps its indentation, which matters for an IndentationError. The Duck never shows reference code and never touches the editor. Version 1.1 (stage 5, Task 10 fix round 2): once the heading has taken focus the note tells the screen through onFocused, so the screen stops asking and a later render or mount never pulls focus back from the editor. Version 1.2 (stage 6): focus alone scrolled only the heading onto a laptop screen and left the Duck's words under it, so the note now brings itself into view whole when it opens from a press.
 */
import { useEffect, useId, useMemo, useRef } from 'react'
import type { Challenge } from '../../challenges/types.ts'
import fingerprintsText from '../../challenges/python/fingerprints.json?raw'
import { duckNote } from '../../runner/duck.ts'
import type { DuckNote as DuckWords, Fingerprints } from '../../runner/duck.ts'
import type { RoundResult } from '../../runner/types.ts'
import { bringIntoView } from '../../ui/motion.ts'
import { DuckSketch } from './DuckSketch.tsx'

/** The note's heading, which is also its accessible name. */
export const DUCK_NOTE_HEADING = "The duck's note"

/** The lead-in before a known mistake's why line. */
export const KNOWN_LEAD = 'A common slip:'

/** Every challenge's known wrong answers as real Pyodide gave them, parsed once. */
const FINGERPRINTS = JSON.parse(fingerprintsText) as Fingerprints

/** What the note is given: the failed result, the code that produced it, its challenge, whether it just opened from a press, and who to tell once its heading has focus. */
interface DuckNoteProps {
  result: RoundResult
  code: string
  challenge: Challenge
  focusOnOpen: boolean
  onFocused?: () => void
}

// Writes the first missed test as a sentence with its values in the code font, leaving out the input for a printed-output round.
function FirstFailure({ failure }: { failure: NonNullable<DuckWords['firstFailure']> }) {
  return (
    <p className="duck-failure">
      {failure.input === '' ? (
        'Your code gave '
      ) : (
        <>
          With <code>{failure.input}</code>, your code gave{' '}
        </>
      )}
      <code>{failure.got}</code> but {failure.who} wanted <code>{failure.expected}</code>.
    </p>
  )
}

// Renders the Duck's note, or nothing for a run the Duck has no words for.
export function DuckNote({ result, code, challenge, focusOnOpen, onFocused }: DuckNoteProps) {
  const note = useMemo(() => duckNote(result, code, challenge, FINGERPRINTS), [result, code, challenge])
  const box = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()

  // Takes focus when the note opens from a press, since the button that opened it is gone, and brings the whole note into view in one move, then says so, so it happens once per open.
  useEffect(() => {
    if (!focusOnOpen || !heading.current || !box.current) return
    heading.current.focus({ preventScroll: true })
    bringIntoView(box.current, 'nearest')
    onFocused?.()
  }, [focusOnOpen, onFocused])

  if (note === null) return null
  return (
    <aside ref={box} className="note note-info duck-note" aria-labelledby={headingId}>
      <div className="duck-note-head">
        <DuckSketch />
        <h3 id={headingId} ref={heading} tabIndex={-1}>
          {DUCK_NOTE_HEADING}
        </h3>
      </div>
      {note.quote && (
        <figure className="duck-quote">
          <figcaption>Line {note.quote.line}</figcaption>
          <pre>
            <code>{note.quote.code}</code>
          </pre>
        </figure>
      )}
      <p className="duck-explain">{note.explain}</p>
      {note.firstFailure && <FirstFailure failure={note.firstFailure} />}
      {note.knownMistake && (
        <p className="duck-known">
          <strong>{KNOWN_LEAD}</strong> {note.knownMistake}
        </p>
      )}
    </aside>
  )
}
