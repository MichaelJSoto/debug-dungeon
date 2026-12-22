/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Moves the page to show something, gently, or at once for a player who asked for less motion.
 * Decision: The app writes the player's motion choice on the root element (applySettings), so it is read from there and always matches what the styles do. Scrolling is the browser's own, so it keeps clear of the code keys row through the page's scroll padding. Version 1.1 (stage 6, laptop check): the lowest line the player can see is worked out here once, since the results and the walkthrough both ask whether something fits above it.
 */

// Says whether the page asks for reduced motion.
export function reducedMotion(): boolean {
  return document.documentElement.dataset.motion === 'reduced'
}

// Gives how far down the screen the player can see: to its foot, or to the scroll padding kept clear for the code keys row.
export function visibleBottom(): number {
  return window.innerHeight - (parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0)
}

// Scrolls the page to show an element: start puts its top at the top of the screen; nearest moves only as far as it takes to show all of it, or its top when it is taller than the screen.
export function bringIntoView(element: HTMLElement, block: 'start' | 'nearest'): void {
  element.scrollIntoView?.({ block, behavior: reducedMotion() ? 'auto' : 'smooth' })
}
