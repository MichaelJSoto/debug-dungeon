/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Turns the arena's sketch shapes into pencil paths for a small SVG on a screen, for the Memory Leak's water line and the Rubber Duck.
 * Decision: Moved out of the leak's sketch when the Duck needed the same drawing, so both draw a shape the same way, with Rough.js's path generator and a wobble fixed by the shape's place, and each paints the paths with its own classes. Only lazy parts import this file, so Rough.js stays out of the first screen. Each path says how it is painted (an ink line, a soft hatch, or a solid ink or paper fill), never a color, so the sketches follow the theme and high contrast through CSS. Version 1.1 (stage 6, Task 8): the pencil every sketch draws with (its wobble, bow and line weight) is SKETCH_OPTIONS, kept here once; the shape drawing, the arena's canvas drawing and the Memory Leak's pool all start from it, and the pool overrides only what makes it a sparse, steady hatch, so no sketch copies the settings by hand.
 */
import * as roughModule from 'roughjs'
import type { RoughGenerator } from 'roughjs/bin/generator.js'
import type { Drawable } from 'roughjs/bin/core.js'
import type { SketchShape } from '../../arena/sketches.ts'

/** The one part of Rough.js the sketches use. */
type Rough = { generator(): RoughGenerator }

/** Rough.js's default export, one level apart between the app build and the tests, as in the arena's drawSketch. */
const roughDefault = (roughModule as unknown as { default: Rough | { default: Rough } }).default
const rough: Rough = 'generator' in roughDefault ? roughDefault : roughDefault.default

/** How one pencil path is painted: an ink line, a soft hatch, or a solid ink or paper fill. */
export type PathKind = 'ink' | 'hatch' | 'ink-fill' | 'paper-fill'

/** One pencil path of a sketch and how it is painted. */
export interface SketchPath {
  d: string
  kind: PathKind
}

/** The pencil every sketch draws with: how much its lines wobble and bow, and how heavy they are. */
export const SKETCH_OPTIONS = Object.freeze({ roughness: 1.4, bowing: 1.2, strokeWidth: 2.5 })

// Makes a Rough.js path generator.
export function sketchGenerator(): RoughGenerator {
  return rough.generator()
}

// Turns one Rough.js drawable into painted paths: its outline in ink, a hatch in soft ink, and a solid fill in the shape's own fill.
export function pathsOf(generator: RoughGenerator, drawable: Drawable, solid: 'ink-fill' | 'paper-fill'): SketchPath[] {
  return drawable.sets.map((set) => ({
    d: generator.opsToPath(set),
    kind: set.type === 'path' ? 'ink' : set.type === 'fillSketch' ? 'hatch' : solid,
  }))
}

// Draws one sketch shape with a wobble fixed by its place in the sketch.
export function drawShape(generator: RoughGenerator, shape: SketchShape, place: number): SketchPath[] {
  const base = { ...SKETCH_OPTIONS, seed: place + 1 }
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
