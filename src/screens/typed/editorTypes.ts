/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: What both code editors (CodeMirror and the plain text box) take and what the typed screen can ask of them.
 * Decision: The two editors share one set of props and one small handle, so the screen never knows which one is on the page and the plain box can stand in while CodeMirror loads. The cursor is handed from one editor to the next through CursorNote, so the swap never interrupts someone who is typing.
 */
import type { RefObject } from 'react'

/** What the screen can ask of the editor on the page. */
export interface EditorHandle {
  /** Puts text at the cursor, replacing any selection, and keeps the editor focused. */
  insert(text: string): void
}

/** The props both editors take. */
export interface EditorProps {
  value: string
  onChange(value: string): void
  disabled: boolean
  label: string
  /** The id of the tip under the editor. */
  describedBy: string
  editorRef: RefObject<EditorHandle | null>
}

/** Where the cursor was in an editor as it left the page: anchor is where the selection began, head is where the cursor is. */
export interface CursorNote {
  focused: boolean
  anchor: number
  head: number
}

/** The props each editor takes from CodeEditor: the screen's own, plus the note one editor leaves for the next. */
export interface SwapProps extends EditorProps {
  cursorNote: RefObject<CursorNote | null>
}

/** Four spaces: one Python indent. */
export const INDENT = '    '

/** How long after Escape a Tab leaves the editor instead of indenting, in milliseconds. */
export const ESCAPE_WINDOW_MS = 2000
