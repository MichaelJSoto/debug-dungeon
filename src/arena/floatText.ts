/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: The words, size and place of the numbers that float up in the arena when someone is hit or heals.
 * Decision: A change is written the way the HP line reads, as HP lost or gained, so a 3 can't be taken for "times 3". The size makes up for a shrunken arena, since the canvas scales its text down with everything else. Plain functions with no Phaser import, so all of it is tested without a canvas. Version 1.1 (stage 6, Task 8): a word can be wider than the whole arena when the arena is tiny, as on a short phone with the Linter's taller header, where the arena is about 50 px tall and UnboundLocalError at the smallest readable size is wider than the canvas, which would clip both its ends. floatFit shrinks such a word just enough to fit between the edge gaps (a whole word a little smaller beats a cut one, and it is one word, so it has nowhere to wrap), and floatMiddle moves a word floated by its middle in from an edge only as far as it must; a word that already fits is unchanged.
 */

/** The text size in a full size arena, in game pixels. */
const FLOAT_SIZE = 34
/** The smallest the text may show on the page, in page pixels. */
const FLOAT_MIN_SHOWN = 16
/** The gap kept between the text and the arena's right edge, in game pixels. */
const EDGE_GAP = 8

// Writes a change in HP with its sign, such as +2 HP, using a true minus sign for a loss.
export function hpChange(amount: number): string {
  return `${amount < 0 ? '\u2212' : '+'}${Math.abs(amount)} HP`
}

// Returns the text size in game pixels, given how many game pixels one page pixel covers.
export function floatSize(gamePixelsPerPagePixel: number): number {
  return Math.max(FLOAT_SIZE, Math.round(FLOAT_MIN_SHOWN * gamePixelsPerPagePixel))
}

// Returns where text of the given width starts: at the wanted spot, or further left when it would run past the arena's right edge.
export function floatLeft(wanted: number, width: number, arenaWidth: number): number {
  return Math.min(wanted, arenaWidth - EDGE_GAP - width)
}

// Returns the scale that fits text of the given width between the arena's edge gaps: 1 when it already fits, smaller only as far as it must.
export function floatFit(width: number, arenaWidth: number): number {
  return Math.min(1, (arenaWidth - EDGE_GAP * 2) / width)
}

// Returns where text of the given width centers: at the wanted spot, or moved in just far enough to keep both ends inside the arena's edge gaps.
export function floatMiddle(wanted: number, width: number, arenaWidth: number): number {
  return Math.min(Math.max(wanted, EDGE_GAP + width / 2), arenaWidth - EDGE_GAP - width / 2)
}
