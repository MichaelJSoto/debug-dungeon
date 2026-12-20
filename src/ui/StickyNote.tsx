/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.2
 * Intent: A sticky note from the senior dev, used for tips (info) and for things that went wrong (warn), such as a save that failed. A note can take an id so a control can point at it with aria-describedby.
 * Decision: A warn note is a status region with a word and an icon at the front, so it is announced and never relies on its color alone. It is a div, not an aside, because an aside's native role does not allow role status (axe's aria-allowed-role); an info note stays an aside, a side remark with no role of its own. Version 1.2 (stage 5, Task 11): a warn note can be shown with live off, for a screen that already reads the same words out through the app's live region, so a screen reader hears them once.
 */
import type { ReactNode } from 'react'

/** What kind of note it is. */
export type NoteTone = 'info' | 'warn'

// Renders a sticky note; a warn note is a div that starts with "Heads up" and is announced politely, unless live is false because the screen already says it through the app's live region.
export function StickyNote({ tone, id, live = true, children }: { tone: NoteTone; id?: string; live?: boolean; children: ReactNode }) {
  if (tone === 'info') {
    return (
      <aside id={id} className="note note-info" data-tone={tone}>
        {children}
      </aside>
    )
  }
  return (
    <div id={id} className="note note-warn" role={live ? 'status' : undefined} data-tone={tone}>
      <strong className="note-lead">
        <span aria-hidden="true">! </span>Heads up:{' '}
      </strong>
      {children}
    </div>
  )
}
