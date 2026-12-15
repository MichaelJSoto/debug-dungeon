/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: The few things the app needs from the browser itself: storage, the system's reduced motion choice and a fresh run seed.
 * Decision: Each one is wrapped so a browser that refuses it (private modes, old engines, test pages) gives a safe fallback instead of an error, and the game flow itself never touches the browser.
 */

// Gets browser storage, or null when the browser refuses it (private modes can throw here).
export function browserStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

// Says whether the system asks for reduced motion; false where the browser cannot tell.
export function systemReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Makes a fresh seed for a shuffled run: 12 random letters and digits.
export function newSeed(): string {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')
}
