/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.5
 * Intent: Checks that every bug and the senior dev have a sketch that fits the 256 by 256 drawing box and has googly eyes, two to a face, and that the floor 2 and floor 3 card bug sketches keep to their briefs.
 * Decision: The box check works out each shape's real edges (an ellipse's width, a circle's radius), so a shape that pokes out of the box fails even when its center is inside. The eye rule counts two to a face, so the Hydra's three heads have six eyes and every other bug has two. Version 1.2 (stage 5): the Ogre holds a pile of plates and the Heisenbug is dashed and faint everywhere but its eyes. Version 1.3 (stage 5, Task 7): floor 3's typed bugs keep to spec section 3: the Recursion Wraith is three ghosts, each smaller than the last, with a face each; the Boilerplate Golem is a stack of five rectangles; the Dangling File Ghost is a page with a folded corner under a sheet; the Memory Leak is a blob with drips and a water line across it. Version 1.4 (stage 5, Task 10): the Rubber Duck's small sketch fits the same box, in profile with one googly eye, and never uses the accent. Version 1.5 (stage 6, Task 8): the shared pencil, SKETCH_OPTIONS, is the arena's own, the arena's canvas drawing starts from it, and the shape drawing still draws the Duck to the byte as it did before it took the shared settings.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { DUCK_SKETCH, SKETCHES, SKETCH_SIZE, sketchBounds } from '../../src/arena/sketches.ts'
import type { SketchShape } from '../../src/arena/sketches.ts'
import { BUGS, TYPED_BUGS } from '../../src/core/bugs.ts'
import { SKETCH_OPTIONS, drawShape, sketchGenerator } from '../../src/screens/typed/sketchPaths.ts'

const SUBJECTS = [...Object.keys(BUGS), ...Object.keys(TYPED_BUGS), 'seniorDev'] as (keyof typeof SKETCHES)[]

/** How many faces each sketch has; every subject not listed has one. */
const FACES: Partial<Record<keyof typeof SKETCHES, number>> = { spaghettiHydra: 3, recursionWraith: 3 }

/** The arena subjects floor 2 adds. */
const FLOOR_2_SUBJECTS = ['indentationImp', 'raceConditionRats', 'typeErrorToad', 'scopeCreep', 'spiderEggs', 'spaghettiHydra'] as const

/** The arena subjects floor 3 adds: its two card bugs, its three elites and its boss. */
const FLOOR_3_SUBJECTS = ['stackOverflowOgre', 'heisenbug', 'recursionWraith', 'boilerplateGolem', 'danglingFileGhost', 'memoryLeak'] as const

/** A shape that is not an eye, so its points can be read. */
type Drawn = Extract<SketchShape, { points: number[] }>

// Returns the shapes of a sketch that are not eyes.
function drawn(id: keyof typeof SKETCHES): Drawn[] {
  return SKETCHES[id].filter((s): s is Drawn => s.kind !== 'eye')
}

// Says whether a shape is a four-cornered polygon with level top and bottom edges and upright sides: a rectangle.
function isRectangle(s: Drawn): boolean {
  if (s.kind !== 'polygon' || s.points.length !== 8) return false
  const xs = new Set(s.points.filter((_, i) => i % 2 === 0))
  const ys = new Set(s.points.filter((_, i) => i % 2 === 1))
  return xs.size === 2 && ys.size === 2
}

// Checks the sketch table holds exactly the bugs and the senior dev, so a new bug id without a sketch, or a sketch for no bug, fails here.
test('SKETCHES has exactly one entry per bug and the senior dev', () => {
  expect(Object.keys(SKETCHES).sort()).toEqual([...SUBJECTS].sort())
  for (const id of [...FLOOR_2_SUBJECTS, ...FLOOR_3_SUBJECTS]) expect(SUBJECTS, id).toContain(id)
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

// Checks the Recursion Wraith is three ghosts, each a filled body narrower than the one before, so it reads as a copy splitting into smaller copies.
test('the Recursion Wraith is three ghosts, each smaller than the last', () => {
  const bodies = drawn('recursionWraith').filter((s) => s.fill === 'body')
  expect(bodies).toHaveLength(3)
  const widths = bodies.map((s) => sketchBounds(s)[2] - sketchBounds(s)[0])
  expect(widths[0]).toBeGreaterThan(widths[1])
  expect(widths[1]).toBeGreaterThan(widths[2])
})

// Checks the Boilerplate Golem is a stack of five filled rectangles, one sitting on the next, top to bottom.
test('the Boilerplate Golem is a stack of five rectangles', () => {
  const blocks = drawn('boilerplateGolem').filter((s) => s.fill === 'body' && isRectangle(s))
  expect(blocks).toHaveLength(5)
  const boxes = blocks.map(sketchBounds).sort((a, b) => a[1] - b[1])
  for (let i = 1; i < boxes.length; i++) expect(boxes[i][1], `block ${i}`).toBe(boxes[i - 1][3])
})

// Checks the Dangling File Ghost is a page with a folded corner (a five-cornered polygon and the fold's line) under a filled sheet with a wavy hem.
test('the Dangling File Ghost is a folded page under a sheet', () => {
  const shapes = drawn('danglingFileGhost')
  const page = shapes.find((s) => s.kind === 'polygon' && s.points.length === 10 && s.fill === 'paper')
  expect(page).toBeDefined()
  const sheet = shapes.find((s) => s.kind === 'polygon' && s.fill === 'body')
  expect(sheet).toBeDefined()
  expect(sketchBounds(sheet!)[1]).toBeLessThan(sketchBounds(page!)[1])
})

// Checks the Memory Leak is a filled blob with at least two drips under it and a level water line across most of the box.
test('the Memory Leak drips and has a water line', () => {
  const shapes = drawn('memoryLeak')
  const blob = shapes.find((s) => s.fill === 'body')
  expect(blob).toBeDefined()
  const drips = shapes.filter((s) => (s.kind === 'ellipse' || s.kind === 'circle') && s.fill === 'ink')
  expect(drips.length).toBeGreaterThanOrEqual(2)
  const water = shapes.filter((s) => s.kind === 'line' && s.points[1] === s.points[3] && Math.abs(s.points[2] - s.points[0]) >= 180)
  expect(water).toHaveLength(1)
  expect(water[0].points[1]).toBeGreaterThan(sketchBounds(blob!)[1])
})

// Checks the Rubber Duck's sketch fits the box, faces right in profile with one googly eye ahead of its body's middle, and keeps off the accent.
test('the Rubber Duck sketch fits the box with one eye and no accent', () => {
  expect(DUCK_SKETCH.filter((s) => s.kind === 'eye')).toHaveLength(1)
  for (const shape of DUCK_SKETCH) {
    const [minX, minY, maxX, maxY] = sketchBounds(shape)
    expect(minX, shape.kind).toBeGreaterThanOrEqual(0)
    expect(minY, shape.kind).toBeGreaterThanOrEqual(0)
    expect(maxX, shape.kind).toBeLessThanOrEqual(SKETCH_SIZE)
    expect(maxY, shape.kind).toBeLessThanOrEqual(SKETCH_SIZE)
    if (shape.kind !== 'eye') expect(shape.fill).not.toBe('accent')
  }
  const eye = DUCK_SKETCH.find((s) => s.kind === 'eye')!
  expect(eye.kind === 'eye' && eye.x).toBeGreaterThan(SKETCH_SIZE / 2)
})

// Checks the shared sketch settings are the arena's pencil: the wobble, the bow and the line weight every sketch draws with.
test("SKETCH_OPTIONS holds the arena's pencil", () => {
  expect(SKETCH_OPTIONS).toEqual({ roughness: 1.4, bowing: 1.2, strokeWidth: 2.5 })
  const arena = readFileSync(join(import.meta.dirname, '../../src/arena/drawSketch.ts'), 'utf8')
  expect(arena).toContain('...SKETCH_OPTIONS')
})

// Checks the shape drawing still draws the Duck exactly as it did before it took the shared settings: the fingerprint is of the paths as they stood on Dec 21, before the change.
test('drawShape draws the Duck with the same paths as before', () => {
  const generator = sketchGenerator()
  const paths = DUCK_SKETCH.flatMap((shape, place) => drawShape(generator, shape, place))
  const text = paths.map((path) => `${path.kind} ${path.d}`).join('\n')
  expect(`${paths.length} ${createHash('sha256').update(text).digest('hex')}`).toBe('13 a2231456b19381730becb48debed451d2aefcfeb9b380a2ed7450d4d9d857a90')
})
