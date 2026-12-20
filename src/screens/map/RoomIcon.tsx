/*
 * Programmer: Michael Soto
 * Date: 2026-12-17
 * Version: 1.2
 * Intent: Small pencil icons for each kind of room on the floor map, and the check that marks a visited room.
 * Decision: Every icon sits beside a word and is hidden from screen readers, so an icon never carries meaning alone. They are drawn in the text color with plain strokes, so they follow every theme and high contrast. A boss room draws its own boss: floor 1's the Logic Bomb's bomb, floor 2's the Hydra's three noodle necks, so the icon never promises the wrong fight. The pen they share (no fill, the text color, round ends and joins) is set once in map.css rather than on every path, which keeps the first screen's script inside its budget. Version 1.2 (stage 5, Task 8): floor 3's boss room draws the Memory Leak, a drippy blob over a wavy water line.
 */
import type { RoomKind } from '../../core/floor.ts'

/** The strokes of each icon in a 24 by 24 box. The mystery room has none, since its question mark is its icon. */
const ICON_PATHS: Record<Exclude<RoomKind, 'mystery'> | 'hydra' | 'leak', string> = {
  fight: 'M8 9c0-3 8-3 8 0v6c0 4-8 4-8 0z M12 9v10 M8 12H4 M8 16l-3 2 M16 12h4 M16 16l3 2 M10 6 8 3 M14 6l2-3',
  elite: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
  shop: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z M15 9c-1-2-6-2-6 0s6 2 6 4-5 2-6 0 M12 6v2 M12 16v2',
  rest: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z M16 11h2a2 2 0 0 1 0 4h-2 M8 3v3 M12 3v3',
  boss: 'M11 21a7 7 0 1 0 0-14 7 7 0 1 0 0 14z M15 8l3-3 M18 5h3 M18 5V2',
  typed: 'M5 4h14v12l-4 4H5z M15 20v-4h4 M8 9h8 M8 13h5',
  hydra: 'M8 21c-3-4 0-6-3-10a2.5 2.5 0 1 1 .1 0M12 21c-2-4 2-9 0-13a2.5 2.5 0 1 1 .1 0M16 21c3-4 0-6 3-10a2.5 2.5 0 1 1 .1 0',
  leak: 'M5 13c0-5 3-9 7-9s7 4 7 9c0 2-1.5 3-3 3-1 0-1 2-2 2s-1-2-2-2-1 2-2 2-1-2-2-2c-1.5 0-3-1-3-3z M2 21c2-1.5 3.5 1.5 5 0s3.5 1.5 5 0 3.5 1.5 5 0 3 1.5 5 0',
}

// Draws the icon for a kind of room, the Hydra for floor 2's boss, the Memory Leak for floor 3's, or nothing for the mystery room.
export function RoomIcon({ kind }: { kind: RoomKind | 'hydra' | 'leak' }) {
  if (kind === 'mystery') return null
  return (
    <svg className="room-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path d={ICON_PATHS[kind]} strokeWidth="1.8" />
    </svg>
  )
}

// Draws the check that marks a room already cleared.
export function DoneMark() {
  return (
    <svg className="room-done" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M4 13l5 5L20 6" strokeWidth="2.6" />
    </svg>
  )
}
