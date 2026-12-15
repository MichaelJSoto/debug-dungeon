/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: The note that tells the player a new version of Debug Dungeon is online, with the Reload button that picks it up.
 * Decision: The note only shows when the site clearly said a newer version is out, never on a guess, and it promises the run carries over because the run log is written before any part loads. Reload is the screen's one accent while the note shows. The note is said through the live region as well as shown, because it appears in the middle of play.
 */
import { useEffect } from 'react'
import { Button } from '../ui/Button.tsx'
import { announce } from '../ui/LiveRegion.tsx'
import { StickyNote } from '../ui/StickyNote.tsx'

/** The fixed new version line from the design. */
export const UPDATE_NOTE = 'A new version of Debug Dungeon is out. Reload to play it, and your run picks up where you left off.'

// Renders the new version note and says it once to screen reader users.
export function UpdateNotice() {
  useEffect(() => {
    announce(UPDATE_NOTE)
  }, [])
  return (
    <StickyNote tone="warn">
      {UPDATE_NOTE}{' '}
      <Button variant="accent" data-update="reload" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </StickyNote>
  )
}
