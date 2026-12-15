/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks that every bug and the senior dev have a sketch that fits the 256 by 256 drawing box and has two eyes.
 * Decision: The box check works out each shape's real edges (an ellipse's width, a circle's radius), so a shape that pokes out of the box fails even when its center is inside.
 */
import { expect, test } from 'vitest'
import { SKETCHES, SKETCH_SIZE, sketchBounds } from '../../src/arena/sketches.ts'
import { BUGS, TYPED_BUGS } from '../../src/core/bugs.ts'

const SUBJECTS = [...Object.keys(BUGS), ...Object.keys(TYPED_BUGS), 'seniorDev'] as (keyof typeof SKETCHES)[]

// Checks every bug id and the senior dev have a sketch with exactly two eyes and every edge inside the box.
test('every AnyBugId has a sketch with two eyes and all points inside 0 to 256', () => {
  expect(SKETCH_SIZE).toBe(256)
  for (const id of SUBJECTS) {
    const shapes = SKETCHES[id]
    expect(shapes, id).toBeDefined()
    expect(shapes.filter((s) => s.kind === 'eye'), id).toHaveLength(2)
    for (const shape of shapes) {
      const [minX, minY, maxX, maxY] = sketchBounds(shape)
      expect(minX, `${id} ${shape.kind}`).toBeGreaterThanOrEqual(0)
      expect(minY, `${id} ${shape.kind}`).toBeGreaterThanOrEqual(0)
      expect(maxX, `${id} ${shape.kind}`).toBeLessThanOrEqual(SKETCH_SIZE)
      expect(maxY, `${id} ${shape.kind}`).toBeLessThanOrEqual(SKETCH_SIZE)
    }
  }
})

// Checks each sketch has a body to fill, not only lines and eyes.
test('every sketch has at least one filled body shape', () => {
  for (const id of SUBJECTS) expect(SKETCHES[id].some((s) => s.kind !== 'eye' && s.fill === 'body'), id).toBe(true)
})

// Checks the box of a shape is worked out from its real edges.
test('sketchBounds uses each shape kind\'s real edges', () => {
  expect(sketchBounds({ kind: 'ellipse', points: [128, 128, 100, 60] })).toEqual([78, 98, 178, 158])
  expect(sketchBounds({ kind: 'circle', points: [50, 50, 40] })).toEqual([30, 30, 70, 70])
  expect(sketchBounds({ kind: 'polygon', points: [10, 20, 30, 5, 40, 50] })).toEqual([10, 5, 40, 50])
  expect(sketchBounds({ kind: 'eye', x: 100, y: 90, r: 10 })).toEqual([90, 80, 110, 100])
})

// Checks no sketch uses the accent color, which each screen keeps for its one main action.
test('no sketch uses the accent fill', () => {
  for (const id of SUBJECTS) expect(SKETCHES[id].filter((s) => s.kind !== 'eye' && s.fill === 'accent'), id).toEqual([])
})
