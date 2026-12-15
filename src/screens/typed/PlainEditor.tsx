/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: A plain text box for Python, used while CodeMirror loads and in the screen tests.
 * Decision: It follows the same keyboard rules as the real editor: Tab puts in four spaces, and Tab right after Escape moves on to the next control, so a keyboard user is never trapped. Inserting goes through setRangeText so the cursor lands after the new text. The cursor is noted in a layout effect's cleanup, which runs while the box is still on the page and focused.
 */
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { ESCAPE_WINDOW_MS, INDENT } from './editorTypes.ts'
import type { SwapProps } from './editorTypes.ts'

// Renders the plain Python text box.
export function PlainEditor({ value, onChange, disabled, label, describedBy, editorRef, cursorNote }: SwapProps) {
  const box = useRef<HTMLTextAreaElement>(null)
  const escapedAt = useRef(-Infinity)

  // Notes the cursor as the box leaves, for the editor that takes its place.
  useLayoutEffect(() => {
    const el = box.current!
    return () => {
      const backward = el.selectionDirection === 'backward'
      cursorNote.current = {
        focused: document.activeElement === el,
        anchor: backward ? el.selectionEnd : el.selectionStart,
        head: backward ? el.selectionStart : el.selectionEnd,
      }
    }
  }, [cursorNote])

  // Puts text at the cursor and reports the new code.
  useEffect(() => {
    editorRef.current = {
      insert(text) {
        const el = box.current
        if (el === null || el.readOnly) return
        el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end')
        onChange(el.value)
        el.focus()
      },
    }
  }, [editorRef, onChange])

  // Indents on Tab, unless Escape came just before, so Tab can still leave the box.
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Escape') {
      escapedAt.current = performance.now()
      return
    }
    if (event.key !== 'Tab' || event.shiftKey || disabled) return
    if (performance.now() - escapedAt.current < ESCAPE_WINDOW_MS) {
      escapedAt.current = -Infinity
      return
    }
    event.preventDefault()
    editorRef.current?.insert(INDENT)
  }

  return (
    <textarea
      ref={box}
      className="plain-editor"
      aria-label={label}
      aria-describedby={describedBy}
      value={value}
      readOnly={disabled}
      spellCheck={false}
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      rows={8}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
    />
  )
}
