/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Checks where the floor map puts each room: rows run from the start at the top to the boss at the bottom, and no two rooms ever land on the same spot.
 * Decision: Positions are checked for both kinds of floor, the fixed tutorial chain and 200 seeded floors, because the map screen draws whatever the floor builder makes. Version 1.1 (stage 6, Task 11): a row is ordered by its parents, so a hand-made floor whose links would cross draws none, and across 200 seeds on each of the three floors the only crossings left are the ones no order avoids (a row of two where both lead to both). The words are Mystery and Code.
 */
import { expect, test } from 'vitest'
import { generateFloor, tutorialFloor } from '../../src/core/floor.ts'
import type { Floor } from '../../src/core/floor.ts'
import { createRng } from '../../src/core/rng.ts'
import { ROOM_WORDS, layoutMap } from '../../src/screens/map/layoutMap.ts'

// Checks a seeded floor starts in row 0 at the top and ends with the boss alone in the last row at the bottom.
test('layoutMap puts start in row 0 and the boss in the last row', () => {
  const floor = generateFloor(createRng('map-1'), { rooms: 8 })
  const spots = layoutMap(floor)
  const start = spots.find((s) => s.id === 'start')!
  const boss = spots.find((s) => s.id === 'boss')!
  expect(start.row).toBe(0)
  expect(boss.row).toBe(Math.max(...spots.map((s) => s.row)))
  expect(boss.row).toBe(4)
  expect(start.y).toBeLessThan(boss.y)
  expect(spots.filter((s) => s.row === 1)).toHaveLength(2)
  expect(spots.filter((s) => s.row === boss.row)).toHaveLength(1)
})

// Checks the tutorial chain gets one room per row, centered.
test('layoutMap puts the tutorial chain one room per row', () => {
  const spots = layoutMap(tutorialFloor())
  expect(spots.map((s) => s.row)).toEqual([0, 1, 2, 3, 4, 5, 6])
  expect(new Set(spots.map((s) => s.x))).toEqual(new Set([50]))
})

// Checks that every position sits inside the 0 to 100 box and no two rooms share one, across 200 seeds.
test('no two rooms share a position for 200 seeds', () => {
  for (let i = 0; i < 200; i++) {
    const spots = layoutMap(generateFloor(createRng(`seed-${i}`), { rooms: 8 }))
    expect(spots).toHaveLength(8)
    expect(new Set(spots.map((s) => `${s.x},${s.y}`)).size).toBe(8)
    for (const s of spots) {
      expect(s.x).toBeGreaterThanOrEqual(0)
      expect(s.x).toBeLessThanOrEqual(100)
      expect(s.y).toBeGreaterThanOrEqual(0)
      expect(s.y).toBeLessThanOrEqual(100)
    }
  }
})

// Checks every kind of room has a word: the mystery room says Mystery beside its question mark icon, and a typed room says Code, which is what the player does there.
test('every room kind has a word', () => {
  expect(ROOM_WORDS).toEqual({ fight: 'Fight', elite: 'Elite', shop: 'Shop', rest: 'Rest', mystery: 'Mystery', boss: 'Boss', typed: 'Code' })
})

// Counts the pairs of lines between two neighbouring rows that cross, from where layoutMap put the rooms.
function crossings(floor: Floor): number {
  const spots = new Map(layoutMap(floor).map((s) => [s.id, s]))
  const links = floor.rooms.flatMap((room) => room.next.filter((to) => spots.get(to)!.row === spots.get(room.id)!.row + 1).map((to) => [spots.get(room.id)!, spots.get(to)!] as const))
  let count = 0
  for (let i = 0; i < links.length; i++) {
    for (let j = i + 1; j < links.length; j++) {
      const [a, b] = [links[i], links[j]]
      if (a[0].row !== b[0].row) continue
      if ((a[0].x - b[0].x) * (a[1].x - b[1].x) < 0) count++
    }
  }
  return count
}

// Checks a row is ordered by where the rooms that lead to it sit, so a room under its parent's side never swaps sides across the gap.
test('layoutMap orders a row by its parents so the lines do not cross', () => {
  const floor: Floor = {
    startId: 'start',
    bossId: 'boss',
    rooms: [
      { id: 'start', kind: 'fight', next: ['a', 'b'] },
      { id: 'a', kind: 'shop', next: ['d'] },
      { id: 'b', kind: 'rest', next: ['c'] },
      { id: 'c', kind: 'fight', next: ['boss'] },
      { id: 'd', kind: 'elite', next: ['boss'] },
      { id: 'boss', kind: 'boss', next: [] },
    ],
  }
  const spots = new Map(layoutMap(floor).map((s) => [s.id, s]))
  expect(spots.get('a')!.x).toBeLessThan(spots.get('b')!.x)
  expect(spots.get('d')!.x).toBeLessThan(spots.get('c')!.x)
  expect(crossings(floor)).toBe(0)
})

// Counts the crossings no order can avoid: a row of two rooms where both lead to both rooms of the next row always draws one X.
function unavoidable(floor: Floor): number {
  const spots = layoutMap(floor)
  let count = 0
  for (const row of new Set(spots.map((s) => s.row))) {
    const here = spots.filter((s) => s.row === row)
    const ahead = spots.filter((s) => s.row === row + 1)
    const both = here.length === 2 && ahead.length === 2 && here.every((s) => ahead.every((a) => floor.rooms.find((r) => r.id === s.id)!.next.includes(a.id)))
    if (both) count++
  }
  return count
}

// Checks no seeded floor on any of the three floors draws a crossing that another order of its rows would avoid, across 200 seeds each.
test('no seeded floor draws a crossing it could avoid', () => {
  for (const floorNumber of [1, 2, 3] as const) {
    for (let i = 0; i < 200; i++) {
      const floor = generateFloor(createRng(`cross-${floorNumber}-${i}`), { rooms: 8, floor: floorNumber })
      expect(crossings(floor), `floor ${floorNumber} seed ${i}`).toBe(unavoidable(floor))
    }
  }
})
