/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: A flat sheet of sketchbook paper that holds one screen's content, with a hand-drawn edge.
 * Decision: The uneven edge is drawn in CSS (border radii that differ per corner) instead of a canvas, so it needs no script and scales with text size. A Sheet is only ever placed at the top of a screen, never inside another Sheet, so nothing reads as a card in a card.
 */
import type { HTMLAttributes } from 'react'

// Renders a sheet of paper around its children.
export function Sheet({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section {...rest} className={['sheet', className].filter(Boolean).join(' ')} />
}
