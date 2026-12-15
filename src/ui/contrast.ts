/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Measures how readable one color is on another.
 * Decision: Uses the WCAG 2 relative luminance formula, the same one browser accessibility checkers use, so the color tests and the axe checks in the browser agree.
 */

// Turns one 0 to 255 color channel into its linear light value.
function linear(channel: number): number {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

// Gives the relative luminance of a #rrggbb color, from 0 (black) to 1 (white).
function luminance(hex: string): number {
  const value = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!value) throw new Error(`Expected a #rrggbb color, got ${hex}`)
  const n = parseInt(value[1], 16)
  return 0.2126 * linear((n >> 16) & 255) + 0.7152 * linear((n >> 8) & 255) + 0.0722 * linear(n & 255)
}

/** The WCAG contrast ratio of two #rrggbb colors, from 1 to 21, in either order. */
export function contrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground)
  const b = luminance(background)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
