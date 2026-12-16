/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Shows one of the senior dev's notes as a sticky note, signed "Senior dev", with a Got it button that puts it away (left off where the note is the screen's own content, as between floors).
 * Decision: The note sits in the page's flow near the top of the screen, never floating over the hand or the Run code button, so it can be read and ignored at once. It is a labelled complementary region, so screen reader users can find it or skip it, and putting it away only hides it for this room; the next room's note still shows.
 */
import { useState } from 'react'
import { SENIOR_DEV_NOTES } from '../../content/seniorDevNotes.ts'
import { Button } from '../../ui/Button.tsx'

// Renders the senior dev's note for this room until the player puts it away; an unknown key shows nothing, and a note that can't be put away has no Got it.
export function DevNote({ roomId, dismissible = true }: { roomId: string; dismissible?: boolean }) {
  const [away, setAway] = useState(false)
  const note = SENIOR_DEV_NOTES[roomId]
  if (note === undefined || away) return null
  return (
    <aside className="note note-info dev-note" aria-label="Note from the senior dev" data-note={roomId}>
      <p className="dev-note-lesson">
        <strong>{note.lesson}</strong>
      </p>
      {note.lines.map((line) => (
        <p key={line}>{line}</p>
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
