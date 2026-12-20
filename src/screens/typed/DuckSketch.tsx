/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: The Rubber Duck's small pencil sketch, for its note on the typed screen and its row in the shop.
 * Decision: The sketch is decoration, hidden from screen readers, and the words beside it carry the meaning. It is drawn from DUCK_SKETCH with the same shape drawing as the Memory Leak, into a small SVG painted by class (ink and paper, never the accent), so it follows the paper and after hours themes and high contrast through CSS. Its paths are worked out once, since the wobble is fixed by each shape's place. Its styles live in duck.css, which loads with this file, so neither reaches the first screen.
 */
import { DUCK_SKETCH, SKETCH_SIZE } from '../../arena/sketches.ts'
import { drawShape, sketchGenerator } from './sketchPaths.ts'
import type { SketchPath } from './sketchPaths.ts'
import './duck.css'

/** The Duck's paths once worked out. */
let drawn: SketchPath[] | null = null

// Works out the Duck's paths once, shape by shape.
function duckPaths(): SketchPath[] {
  if (drawn) return drawn
  const generator = sketchGenerator()
  drawn = DUCK_SKETCH.flatMap((shape, place) => drawShape(generator, shape, place))
  return drawn
}

// Renders the Duck's sketch, hidden from screen readers.
export function DuckSketch() {
  return (
    <svg className="duck-sketch" viewBox={`0 0 ${SKETCH_SIZE} ${SKETCH_SIZE}`} aria-hidden="true" focusable="false">
      {duckPaths().map((path, i) => (
        <path key={i} d={path.d} className={`duck-${path.kind}`} />
      ))}
    </svg>
  )
}
