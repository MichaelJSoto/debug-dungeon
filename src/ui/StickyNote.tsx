/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: A sticky note from the senior dev, used for tips (info) and for things that went wrong (warn), such as a save that failed.
 * Decision: A warn note is a status region with a word and an icon at the front, so it is announced and never relies on its color alone.
 */
import type { ReactNode } from 'react'

/** What kind of note it is. */
export type NoteTone = 'info' | 'warn'

// Renders a sticky note; a warn note starts with "Heads up" and is announced politely.
export function StickyNote({ tone, children }: { tone: NoteTone; children: ReactNode }) {
  return (
    <aside className={`note note-${tone}`} role={tone === 'warn' ? 'status' : undefined} data-tone={tone}>
      {tone === 'warn' && (
        <strong className="note-lead">
          <span aria-hidden="true">! </span>Heads up:{' '}
        </strong>
      )}
      {children}
    </aside>
  )
}
