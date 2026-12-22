/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.2
 * Intent: One polite live region for the whole app, so screens can tell screen reader users what changed (a hit, a passed test, a saved setting) without moving focus.
 * Decision: announce() is a plain function any screen can call; it clears the region and sets the new text on the next frame, so saying the same words twice is still read twice. Version 1.1 (stage 7): a line is taken out 8 seconds after it is set, so someone browsing the page later doesn't meet old news at its end; each new line starts the wait again, and leaving a screen clears nothing, since the region sits outside the screens. Version 1.2 (stage 7): a line said just before the region goes away starts no timer, since that timer would fire with no page left.
 */
import { useEffect, useState } from 'react'

/** How long a line stays in the region, in milliseconds: long enough for any screen reader to pick it up. */
export const CLEAR_AFTER_MS = 8000

let speak: ((text: string) => void) | null = null

// Says a short line to screen reader users through the live region, if one is on the page.
export function announce(text: string): void {
  speak?.(text)
}

// Renders the hidden polite region and lets announce() write to it while it is mounted.
export function LiveRegion() {
  const [text, setText] = useState('')
  useEffect(() => {
    let clearing: ReturnType<typeof setTimeout> | undefined
    let gone = false
    // Empties the region, sets the new line a frame later so a repeat is still read, and starts that line's wait before the region is emptied again; a frame that comes after the region is gone does nothing, so no timer outlives the page.
    speak = (next) => {
      setText('')
      const later = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn: () => void) => setTimeout(fn, 16)
      later(() => {
        if (gone) return
        clearTimeout(clearing)
        setText(next)
        clearing = setTimeout(() => setText(''), CLEAR_AFTER_MS)
      })
    }
    return () => {
      speak = null
      gone = true
      clearTimeout(clearing)
    }
  }, [])
  return (
    <div className="visually-hidden" role="status" aria-live="polite" data-testid="live-region">
      {text}
    </div>
  )
}
