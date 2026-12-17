/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.1
 * Intent: A sticky note from the senior dev, used for tips (info) and for things that went wrong (warn), such as a save that failed. A note can take an id so a control can point at it with aria-describedby.
 * Decision: A warn note is a status region with a word and an icon at the front, so it is announced and never relies on its color alone. It is a div, not an aside, because an aside's native role does not allow role status (axe's aria-allowed-role); an info note stays an aside, a side remark with no role of its own.
 */
import type { ReactNode } from 'react'

/** What kind of note it is. */
export type NoteTone = 'info' | 'warn'

// Renders a sticky note; a warn note is a div that starts with "Heads up" and is announced politely.
export function StickyNote({ tone, id, children }: { tone: NoteTone; id?: string; children: ReactNode }) {
  if (tone === 'info') {
    return (
      <aside id={id} className="note note-info" data-tone={tone}>
        {children}
      </aside>
    )
  }
  return (
    <div id={id} className="note note-warn" role="status" data-tone={tone}>
      <strong className="note-lead">
        <span aria-hidden="true">! </span>Heads up:{' '}
      </strong>
      {children}
    </div>
  )
}
