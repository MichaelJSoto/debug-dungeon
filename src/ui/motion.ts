/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.0
 * Intent: Moves the page to show something, gently, or at once for a player who asked for less motion.
 * Decision: The app writes the player's motion choice on the root element (applySettings), so it is read from there and always matches what the styles do. Scrolling is the browser's own, so it keeps clear of the code keys row through the page's scroll padding.
 */

// Says whether the page asks for reduced motion.
export function reducedMotion(): boolean {
  return document.documentElement.dataset.motion === 'reduced'
}

// Scrolls the page to show an element: start puts its top at the top of the screen; nearest moves only as far as it takes to show all of it, or its top when it is taller than the screen.
export function bringIntoView(element: HTMLElement, block: 'start' | 'nearest'): void {
  element.scrollIntoView?.({ block, behavior: reducedMotion() ? 'auto' : 'smooth' })
}
