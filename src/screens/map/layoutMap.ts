/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Places each room of a floor in a 0 to 100 box for the map screen, and gives each kind of room its word.
 * Decision: A room's row is its fewest steps from the start, found by walking the links, so the same code lays out the seeded floor (five rows, two rooms in each choice row) and the tutorial chain (one room per row). Rooms in a row keep the floor's own order, so the left room is always the first one the floor lists.
 */
import type { Floor, RoomKind } from '../../core/floor.ts'

/** Where one room sits on the map. */
export interface MapSpot {
  id: string
  x: number
  y: number
  kind: RoomKind
  row: number
}

/** The word shown on each kind of room. The mystery room shows a question mark until it is visited. */
export const ROOM_WORDS: Record<RoomKind, string> = {
  fight: 'Fight',
  elite: 'Elite',
  shop: 'Shop',
  rest: 'Rest',
  mystery: '?',
  boss: 'Boss',
  typed: 'Note',
}

/** The word a screen reader hears for each kind of room. */
export const ROOM_SPOKEN: Record<RoomKind, string> = { ...ROOM_WORDS, mystery: 'Mystery' }

/** Space kept above the first row and below the last, so room buttons never hang off the box. */
const EDGE = 8

/** How far from the middle the two rooms of a row sit. */
const SPREAD = 22

// Finds each room's row: its fewest steps from the start room.
function rowsFrom(floor: Floor): Map<string, number> {
  const rows = new Map<string, number>([[floor.startId, 0]])
  const queue = [floor.startId]
  while (queue.length > 0) {
    const id = queue.shift()!
    const room = floor.rooms.find((r) => r.id === id)
    for (const next of room?.next ?? []) {
      if (rows.has(next)) continue
      rows.set(next, rows.get(id)! + 1)
      queue.push(next)
    }
  }
  return rows
}

// Spreads the rooms of one row across the box: one room in the middle, more evenly around it.
function columnX(index: number, count: number): number {
  if (count === 1) return 50
  return 50 - SPREAD + (index * 2 * SPREAD) / (count - 1)
}

// Places every room of the floor: rows top to bottom from start to boss, rooms in a row side by side.
export function layoutMap(floor: Floor): MapSpot[] {
  const rows = rowsFrom(floor)
  const lastRow = Math.max(...rows.values())
  const placed = floor.rooms.filter((room) => rows.has(room.id))
  return placed.map((room) => {
    const row = rows.get(room.id)!
    const inRow = placed.filter((r) => rows.get(r.id) === row)
    const y = lastRow === 0 ? 50 : EDGE + (row * (100 - 2 * EDGE)) / lastRow
    return { id: room.id, x: columnX(inRow.indexOf(room), inRow.length), y, kind: room.kind, row }
  })
}
