/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.3
 * Intent: The Memory Leak on its typed screen: its pencil sketch with the water line raised one level for each miss in the fight.
 * Decision: The words carry the meaning and the sketch is decoration, hidden from screen readers, so nothing depends on the picture or on color: it is drawn in ink and soft ink on paper like the arena's sketches, never in the accent, which stays on Run code. The shapes are the arena's own Memory Leak data (sketches.ts), drawn with Rough.js's path generator into a small SVG the way the Ogre's plate pile is, so the sketch follows the theme and high contrast through CSS and the arena's canvas code stays out of the typed screen. Every shape from the sketch's water line down is water, drawn once at the floor with a sparse soft hatch below the line, and the water group is moved up by a CSS transform, so a rise never redraws the wobble. The rise is 24 units a miss and stops after four, with the water at the blob's chin and its eyes still dry; the words always give the real number past that. The move eases over 250 ms; reduced motion turns that transition off through the app's global rule, so the line simply stands at its new level. The water's hatch reaches far below the box, so the raised water never leaves a gap at the bottom, and the SVG clips it. Version 1.1: the typed screen loads this file lazily, only in the Memory Leak's fight, so it keeps Rough.js out of every other typed room; the words beside the sketch moved to the typed screen so they never wait on this file, and LeakLevel went with them. Version 1.2 (stage 5, Task 10): the shape drawing moved to sketchPaths.ts, shared with the Rubber Duck's sketch, so both draw a shape the same way. Version 1.3 (stage 6, Task 8): the pool starts from SKETCH_OPTIONS, the pencil the other sketches share, and overrides only what makes it the pool: its own seed, no outline, a sparse soft ink hatch, and a calmer wobble and bow so the water reads as still; its paths are exactly the ones it drew before.
 */
import { LEAK_WATER_Y, SKETCHES, SKETCH_SIZE, sketchBounds } from '../../arena/sketches.ts'
import { SKETCH_OPTIONS, drawShape, pathsOf, sketchGenerator } from './sketchPaths.ts'
import type { SketchPath } from './sketchPaths.ts'

/** How far the water rises for each miss, in sketch units. */
export const LEAK_RISE = 24

/** The most levels the water rises; the words give the real cost past it. */
export const LEAK_MOST_LEVELS = 4

/** The pool's Rough.js settings: the shared pencil, with its own seed, no outline, a sparse soft hatch, and a calmer wobble and bow so the water reads as still. */
export const LEAK_POOL_OPTIONS = Object.freeze({ ...SKETCH_OPTIONS, seed: 99, stroke: 'none', fill: 'ink', fillStyle: 'hachure', hachureGap: 14, fillWeight: 1.2, roughness: 1, bowing: 1 })

/** The sketch's paths, worked out once: the blob that stays put and the water that rises. */
interface LeakPaths {
  blob: SketchPath[]
  water: SketchPath[]
}

/** The paths once worked out; the wobble is fixed by each shape's place, so they never change. */
let drawn: LeakPaths | null = null

// Works out the leak's paths once: the blob and its drips, then the water (a soft hatch reaching well below the box, the line and its ripples).
function leakPaths(): LeakPaths {
  if (drawn) return drawn
  const generator = sketchGenerator()
  const blob: SketchPath[] = []
  const water: SketchPath[] = []
  const depth = SKETCH_SIZE - LEAK_WATER_Y + LEAK_RISE * LEAK_MOST_LEVELS + 16
  const pool = generator.rectangle(0, LEAK_WATER_Y, SKETCH_SIZE, depth, LEAK_POOL_OPTIONS)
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
