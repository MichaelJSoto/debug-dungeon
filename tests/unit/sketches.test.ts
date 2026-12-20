/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: Checks that every bug and the senior dev have a sketch that fits the 256 by 256 drawing box and has googly eyes, two to a face, and that the floor 2 and floor 3 card bug sketches keep to their briefs.
 * Decision: The box check works out each shape's real edges (an ellipse's width, a circle's radius), so a shape that pokes out of the box fails even when its center is inside. The eye rule counts two to a face, so the Hydra's three heads have six eyes and every other bug has two. Version 1.2 (stage 5): the Ogre holds a pile of plates and the Heisenbug is dashed and faint everywhere but its eyes.
 */
import { expect, test } from 'vitest'
import { SKETCHES, SKETCH_SIZE, sketchBounds } from '../../src/arena/sketches.ts'
import { BUGS, TYPED_BUGS } from '../../src/core/bugs.ts'

const SUBJECTS = [...Object.keys(BUGS), ...Object.keys(TYPED_BUGS), 'seniorDev'] as (keyof typeof SKETCHES)[]

/** How many faces each sketch has; every subject not listed has one. */
const FACES: Partial<Record<keyof typeof SKETCHES, number>> = { spaghettiHydra: 3 }

/** The arena subjects floor 2 adds. */
const FLOOR_2_SUBJECTS = ['indentationImp', 'raceConditionRats', 'typeErrorToad', 'scopeCreep', 'spiderEggs', 'spaghettiHydra'] as const

// Checks the sketch table holds exactly the bugs and the senior dev, so a new bug id without a sketch, or a sketch for no bug, fails here.
test('SKETCHES has exactly one entry per bug and the senior dev', () => {
  expect(Object.keys(SKETCHES).sort()).toEqual([...SUBJECTS].sort())
  for (const id of FLOOR_2_SUBJECTS) expect(SUBJECTS, id).toContain(id)
})

// Checks every bug id and the senior dev have a sketch with two googly eyes to a face and every edge inside the box.
test('every AnyBugId has a sketch with two eyes to a face and all points inside 0 to 256', () => {
  expect(SKETCH_SIZE).toBe(256)
  for (const id of SUBJECTS) {
    const shapes = SKETCHES[id]
    expect(shapes, id).toBeDefined()
    expect(shapes.filter((s) => s.kind === 'eye'), id).toHaveLength(2 * (FACES[id] ?? 1))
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

// Checks the floor 2 spider is the floor 1 spider, shape for shape, with an egg sac added: more shapes, at least one more filled.
test('the floor 2 spider reuses the spider sketch and adds an egg sac', () => {
  const spider = SKETCHES.offByOneSpider
  const eggs = SKETCHES.spiderEggs
  for (const shape of spider) expect(eggs).toContainEqual(shape)
  const added = eggs.filter((s) => !spider.some((t) => JSON.stringify(t) === JSON.stringify(s)))
  expect(added.length).toBeGreaterThanOrEqual(3)
  expect(added.some((s) => s.kind !== 'eye' && s.fill !== undefined)).toBe(true)
  expect(added.filter((s) => s.kind === 'eye')).toEqual([])
})

// Checks the Hydra's three necks are wavy: each head sits on a run of arcs, not one straight line.
test("the Hydra's heads sit on wavy noodle necks", () => {
  const arcs = SKETCHES.spaghettiHydra.filter((s) => s.kind === 'arc')
  expect(arcs.length).toBeGreaterThanOrEqual(6)
})

// Checks the Ogre holds a pile of plates: at least three flat ellipses stacked one above another.
test('the Ogre holds a pile of plates in its arms', () => {
  const plates = SKETCHES.stackOverflowOgre.filter((s) => s.kind === 'ellipse' && s.points[2] >= 3 * s.points[3])
  expect(plates.length).toBeGreaterThanOrEqual(3)
  const ys = plates.map((s) => (s.kind === 'eye' ? 0 : s.points[1]))
  expect(new Set(ys).size).toBe(plates.length)
})

// Checks the Heisenbug is drawn faintly with a dashed outline: every shape but its googly eyes is dashed, and no other sketch is.
test('the Heisenbug is dashed everywhere but its eyes', () => {
  for (const shape of SKETCHES.heisenbug) {
    if (shape.kind !== 'eye') expect(shape.dashed, shape.kind).toBe(true)
  }
  for (const id of SUBJECTS.filter((id) => id !== 'heisenbug')) {
    expect(SKETCHES[id].some((s) => s.kind !== 'eye' && s.dashed), id).toBe(false)
  }
})
