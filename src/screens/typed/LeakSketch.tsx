/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: The Memory Leak on its typed screen: its pencil sketch with the water line raised one level for each miss in the fight, and, once something has missed, the words "The leak rises: the next miss costs N" beside the test list.
 * Decision: The words carry the meaning and the sketch is decoration, hidden from screen readers, so nothing depends on the picture or on color: it is drawn in ink and soft ink on paper like the arena's sketches, never in the accent, which stays on Run code. The shapes are the arena's own Memory Leak data (sketches.ts), drawn with Rough.js's path generator into a small SVG the way the Ogre's plate pile is, so the sketch follows the theme and high contrast through CSS and the arena's canvas code stays out of the typed screen. Every shape from the sketch's water line down is water, drawn once at the floor with a sparse soft hatch below the line, and the water group is moved up by a CSS transform, so a rise never redraws the wobble. The rise is 24 units a miss and stops after four, with the water at the blob's chin and its eyes still dry; the words always give the real number past that. The move eases over 250 ms; reduced motion turns that transition off through the app's global rule, so the line simply stands at its new level. The water's hatch reaches far below the box, so the raised water never leaves a gap at the bottom, and the SVG clips it.
 */
import * as roughModule from 'roughjs'
import type { RoughGenerator } from 'roughjs/bin/generator.js'
import type { Drawable } from 'roughjs/bin/core.js'
import { LEAK_WATER_Y, SKETCHES, SKETCH_SIZE, sketchBounds } from '../../arena/sketches.ts'
import type { SketchShape } from '../../arena/sketches.ts'

/** The one part of Rough.js the sketch uses. */
type Rough = { generator(): RoughGenerator }

/** Rough.js's default export, one level apart between the app build and the tests, as in the arena's drawSketch. */
const roughDefault = (roughModule as unknown as { default: Rough | { default: Rough } }).default
const rough: Rough = 'generator' in roughDefault ? roughDefault : roughDefault.default

/** How far the water rises for each miss, in sketch units. */
export const LEAK_RISE = 24

/** The most levels the water rises; the words give the real cost past it. */
export const LEAK_MOST_LEVELS = 4

/** How one pencil path is painted: an ink line, a soft hatch, or a solid ink or paper fill. */
type PathKind = 'ink' | 'hatch' | 'ink-fill' | 'paper-fill'

/** One pencil path of the sketch and how it is painted. */
interface SketchPath {
  d: string
  kind: PathKind
}

/** The sketch's paths, worked out once: the blob that stays put and the water that rises. */
interface LeakPaths {
  blob: SketchPath[]
  water: SketchPath[]
}

/** The paths once worked out; the wobble is fixed by each shape's place, so they never change. */
let drawn: LeakPaths | null = null

// Turns one Rough.js drawable into painted paths: its outline in ink, a hatch in soft ink, and a solid fill in the shape's own fill.
function pathsOf(generator: RoughGenerator, drawable: Drawable, solid: 'ink-fill' | 'paper-fill'): SketchPath[] {
  return drawable.sets.map((set) => ({
    d: generator.opsToPath(set),
    kind: set.type === 'path' ? 'ink' : set.type === 'fillSketch' ? 'hatch' : solid,
  }))
}

// Draws one sketch shape with a wobble fixed by its place in the sketch.
function drawShape(generator: RoughGenerator, shape: SketchShape, place: number): SketchPath[] {
  const base = { seed: place + 1, roughness: 1.4, bowing: 1.2, strokeWidth: 2.5 }
  if (shape.kind === 'eye') {
    return [
      ...pathsOf(generator, generator.circle(shape.x, shape.y, shape.r * 2, { ...base, fill: 'paper', fillStyle: 'solid' }), 'paper-fill'),
      ...pathsOf(generator, generator.circle(shape.x + shape.r * 0.3, shape.y + shape.r * 0.2, shape.r, { ...base, roughness: 0.6, fill: 'ink', fillStyle: 'solid' }), 'ink-fill'),
    ]
  }
  const fill =
    shape.fill === 'body'
      ? { fill: 'ink', fillStyle: 'hachure', hachureGap: 7, fillWeight: 1.4 }
      : shape.fill === 'ink' || shape.fill === 'paper'
        ? { fill: shape.fill, fillStyle: 'solid' }
        : {}
  const opts = { ...base, ...fill }
  const solid = shape.fill === 'paper' ? 'paper-fill' : 'ink-fill'
  const p = shape.points
  switch (shape.kind) {
    case 'ellipse':
      return pathsOf(generator, generator.ellipse(p[0], p[1], p[2], p[3], opts), solid)
    case 'circle':
      return pathsOf(generator, generator.circle(p[0], p[1], p[2], opts), solid)
    case 'line':
      return pathsOf(generator, generator.line(p[0], p[1], p[2], p[3], base), solid)
    case 'polygon': {
      const points: [number, number][] = []
      for (let i = 0; i < p.length; i += 2) points.push([p[i], p[i + 1]])
      return pathsOf(generator, generator.polygon(points, opts), solid)
    }
    case 'arc':
      return pathsOf(generator, generator.arc(p[0], p[1], p[2], p[3], p[4], p[5], false, opts), solid)
  }
}

// Works out the leak's paths once: the blob and its drips, then the water (a soft hatch reaching well below the box, the line and its ripples).
function leakPaths(): LeakPaths {
  if (drawn) return drawn
  const generator = rough.generator()
  const blob: SketchPath[] = []
  const water: SketchPath[] = []
  const depth = SKETCH_SIZE - LEAK_WATER_Y + LEAK_RISE * LEAK_MOST_LEVELS + 16
  const pool = generator.rectangle(0, LEAK_WATER_Y, SKETCH_SIZE, depth, { seed: 99, stroke: 'none', fill: 'ink', fillStyle: 'hachure', hachureGap: 14, fillWeight: 1.2, roughness: 1 })
  water.push(...pathsOf(generator, pool, 'ink-fill').filter((path) => path.kind === 'hatch'))
  SKETCHES.memoryLeak.forEach((shape, place) => {
    const paths = drawShape(generator, shape, place)
    if (sketchBounds(shape)[1] >= LEAK_WATER_Y) water.push(...paths)
    else blob.push(...paths)
  })
  drawn = { blob, water }
  return drawn
}

// Draws a list of painted paths.
function Paths({ paths }: { paths: SketchPath[] }) {
  return (
    <>
      {paths.map((path, i) => (
        <path key={i} d={path.d} className={`leak-${path.kind}`} />
      ))}
    </>
  )
}

// Renders the leak's sketch with its water at the level the misses so far have raised it.
export function LeakSketch({ misses }: { misses: number }) {
  const level = Math.min(Math.max(0, misses), LEAK_MOST_LEVELS)
  const { blob, water } = leakPaths()
  return (
    <svg className="leak-sketch" viewBox={`0 0 ${SKETCH_SIZE} ${SKETCH_SIZE}`} aria-hidden="true" focusable="false" data-level={level}>
      <Paths paths={blob} />
      <g className="leak-water" style={{ transform: `translateY(${-level * LEAK_RISE}px)` }}>
        <Paths paths={water} />
      </g>
    </svg>
  )
}

// Renders the leak's block on the typed screen: the sketch, and once anything has missed, what the next miss costs.
export function LeakLevel({ misses, nextCost }: { misses: number; nextCost: number }) {
  return (
    <div className="leak">
      <LeakSketch misses={misses} />
      {misses > 0 && <p className="leak-words">The leak rises: the next miss costs {nextCost}</p>}
    </div>
  )
}
