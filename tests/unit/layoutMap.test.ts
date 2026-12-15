/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks where the floor map puts each room: rows run from the start at the top to the boss at the bottom, and no two rooms ever land on the same spot.
 * Decision: Positions are checked for both kinds of floor, the fixed tutorial chain and 200 seeded floors, because the map screen draws whatever the floor builder makes.
 */
import { expect, test } from 'vitest'
import { generateFloor, tutorialFloor } from '../../src/core/floor.ts'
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

// Checks every kind of room has a word, and the mystery room keeps its question mark.
test('every room kind has a word', () => {
  expect(ROOM_WORDS).toEqual({ fight: 'Fight', elite: 'Elite', shop: 'Shop', rest: 'Rest', mystery: '?', boss: 'Boss', typed: 'Note' })
})
