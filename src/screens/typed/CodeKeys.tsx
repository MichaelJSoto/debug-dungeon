/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: A row of the Python keys a phone keyboard hides (colon, brackets, quotes, equals and Tab), shown on touch screens and kept just above the on-screen keyboard.
 * Decision: Shown only when the main pointer is coarse, since a laptop keyboard already has these keys. The row sits fixed at the bottom of the visual viewport, so it rides on top of the on-screen keyboard. A press never takes focus from the editor, so the keyboard stays open.
 */
import { useEffect, useState } from 'react'
import type { PointerEvent } from 'react'
import { INDENT } from './editorTypes.ts'

/** The keys in the row: what each puts in, what it shows and what a screen reader calls it. */
const KEYS: { text: string; face: string; name: string }[] = [
  { text: ':', face: ':', name: 'Colon' },
  { text: '(', face: '(', name: 'Open bracket' },
  { text: ')', face: ')', name: 'Close bracket' },
  { text: '[', face: '[', name: 'Open square bracket' },
  { text: ']', face: ']', name: 'Close square bracket' },
  { text: '"', face: '"', name: 'Double quote' },
  { text: "'", face: "'", name: 'Single quote' },
  { text: '=', face: '=', name: 'Equals' },
  { text: INDENT, face: 'Tab', name: 'Tab' },
]

// Says whether the main pointer is a finger, and follows changes (a tablet with a keyboard attached).
export function useCoarsePointer(): boolean {
  const [query] = useState(() => (typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null))
  const [coarse, setCoarse] = useState(query?.matches ?? false)
  useEffect(() => {
    if (query === null) return
    // Updates when the pointer kind changes.
    const update = () => setCoarse(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [query])
  return coarse
}

// Follows how far the on-screen keyboard pushes up from the bottom of the window.
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    // Measures the gap between the window's bottom and the visible area's bottom.
    const place = () => setInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop))
    place()
    viewport.addEventListener('resize', place)
    viewport.addEventListener('scroll', place)
    return () => {
      viewport.removeEventListener('resize', place)
      viewport.removeEventListener('scroll', place)
    }
  }, [])
  return inset
}

// Keeps a press from moving focus out of the editor.
function keepFocus(event: PointerEvent<HTMLButtonElement>) {
  event.preventDefault()
}

// Renders the code keys row.
export function CodeKeys({ onInsert }: { onInsert(text: string): void }) {
  const inset = useKeyboardInset()
  return (
    <div className="code-keys" role="group" aria-label="Code keys" style={{ bottom: inset }}>
      {KEYS.map((key) => (
        <button key={key.name} type="button" className="code-key" aria-label={key.name} onPointerDown={keepFocus} onMouseDown={(e) => e.preventDefault()} onClick={() => onInsert(key.text)}>
          <span aria-hidden="true">{key.face}</span>
        </button>
      ))}
    </div>
  )
}
