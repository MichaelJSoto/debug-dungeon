/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.3
 * Intent: Shows one of the senior dev's notes as a sticky note, signed "Senior dev", with a Got it button that puts it away (left off where the note is the screen's own content, as between floors).
 * Decision: The note sits in the page's flow near the top of the screen, never floating over the hand or the Run code button, so it can be read and ignored at once. It is a labelled complementary region, so screen reader users can find it or skip it, and putting it away only hides it for this room; the next room's note still shows. Version 1.2 (stage 5, Task 10): a note can take its own label, so a second note in the same room (the Rubber Duck's gift note under the first typed room's lesson) is a region of its own name that screen readers can tell apart. Version 1.3 (stage 6, Task 11): each line is drawn through CodeText, so the code the senior dev names (int(), if x is not None, for i in range(1, 4)) is set as code.
 */
import { useState } from 'react'
import { SENIOR_DEV_NOTES } from '../../content/seniorDevNotes.ts'
import { Button } from '../../ui/Button.tsx'
import { CodeText } from '../../ui/CodeText.tsx'

// Renders the senior dev's note for this room until the player puts it away; an unknown key shows nothing, a note that can't be put away has no Got it, and a second note in a room takes a label of its own.
export function DevNote({ roomId, dismissible = true, label = 'Note from the senior dev' }: { roomId: string; dismissible?: boolean; label?: string }) {
  const [away, setAway] = useState(false)
  const note = SENIOR_DEV_NOTES[roomId]
  if (note === undefined || away) return null
  return (
    <aside className="note note-info dev-note" aria-label={label} data-note={roomId}>
      <p className="dev-note-lesson">
        <strong>{note.lesson}</strong>
      </p>
      {note.lines.map((line) => (
        <p key={line}>
          <CodeText text={line} />
        </p>
      ))}
      <div className="dev-note-foot">
        <p className="dev-note-sign">Senior dev</p>
        {dismissible && (
          <Button variant="plain" onClick={() => setAway(true)}>
            Got it
          </Button>
        )}
      </div>
    </aside>
  )
}
