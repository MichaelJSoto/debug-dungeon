/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: One polite live region for the whole app, so screens can tell screen reader users what changed (a hit, a passed test, a saved setting) without moving focus.
 * Decision: announce() is a plain function any screen can call; it clears the region and sets the new text on the next frame, so saying the same words twice is still read twice.
 */
import { useEffect, useState } from 'react'

let speak: ((text: string) => void) | null = null

// Says a short line to screen reader users through the live region, if one is on the page.
export function announce(text: string): void {
  speak?.(text)
}

// Renders the hidden polite region and lets announce() write to it while it is mounted.
export function LiveRegion() {
  const [text, setText] = useState('')
  useEffect(() => {
    // Clears the region, then sets the new line a frame later so a repeat is still read.
    speak = (next) => {
      setText('')
      const later = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn: () => void) => setTimeout(fn, 16)
      later(() => setText(next))
    }
    return () => {
      speak = null
    }
  }, [])
  return (
    <div className="visually-hidden" role="status" aria-live="polite" data-testid="live-region">
      {text}
    </div>
  )
}
