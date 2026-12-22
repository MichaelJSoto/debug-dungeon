/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Places each room of a floor in a 0 to 100 box for the map screen, and gives each kind of room its word.
 * Decision: A room's row is its fewest steps from the start, found by walking the links, so the same code lays out the seeded floor (five rows, two rooms in each choice row) and the tutorial chain (one room per row). Rooms in a row keep the floor's own order, so the left room is always the first one the floor lists. Version 1.1 (stage 6, Task 11): each row after the first is ordered by where the rooms leading into it sit (the average across of those in the row above), so a room fed from the left sits on the left and the lines no longer cross where any order could avoid it; ties keep the floor's own order. Only the drawing changes: the floor, its links and its seed are untouched. The mystery room's word is Mystery and a typed room's is Code, and ROOM_SPOKEN went, since every room now shows the word a screen reader hears.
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

/** The word shown on each kind of room, beside its icon; the mystery room's icon is a question mark, and a typed room says Code, which is what the player does there. */
export const ROOM_WORDS: Record<RoomKind, string> = {
  fight: 'Fight',
  elite: 'Elite',
  shop: 'Shop',
  rest: 'Rest',
  mystery: 'Mystery',
  boss: 'Boss',
  typed: 'Code',
}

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

// Places every room of the floor: rows top to bottom from start to boss, rooms in a row side by side. Each row after the first is ordered by where the rooms leading into it sit (the average across of those in the row above), so a room fed from the left sits on the left and the lines don't cross where an order can avoid it; a tie keeps the floor's own order. Only the drawing changes: the floor, its links and its seed are untouched.
export function layoutMap(floor: Floor): MapSpot[] {
  const rows = rowsFrom(floor)
  const lastRow = Math.max(...rows.values())
  const placed = floor.rooms.filter((room) => rows.has(room.id))
  const xs = new Map<string, number>()
  for (let row = 0; row <= lastRow; row++) {
    const inRow = placed.filter((r) => rows.get(r.id) === row)
    const from = (room: (typeof inRow)[number]): number => {
      const parents = placed.filter((p) => rows.get(p.id) === row - 1 && p.next.includes(room.id)).map((p) => xs.get(p.id)!)
      return parents.length === 0 ? 50 : parents.reduce((sum, x) => sum + x, 0) / parents.length
    }
    const ordered = row === 0 ? inRow : [...inRow].sort((a, b) => from(a) - from(b))
    ordered.forEach((room, i) => xs.set(room.id, columnX(i, ordered.length)))
  }
  return placed.map((room) => {
    const row = rows.get(room.id)!
    const y = lastRow === 0 ? 50 : EDGE + (row * (100 - 2 * EDGE)) / lastRow
    return { id: room.id, x: xs.get(room.id)!, y, kind: room.kind, row }
  })
}
