/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.2
 * Intent: Draws a sketch onto a canvas as wobbly pencil lines with Rough.js, in the current palette.
 * Decision: The seed fixes the wobble, so the same seed draws the same picture and a new seed redraws it slightly differently; the arena uses that as the hit wobble. The sketch box is scaled to the canvas, so the arena can draw at twice the size for sharp lines on high density screens. Version 1.1 (stage 5): a dashed shape draws in the softer ink with a dashed outline and a sparser dashed hatch, which is how the Heisenbug looks half there; eyes are never dashed. Version 1.2 (stage 6, Task 8): the pencil's wobble, bow and line weight come from SKETCH_OPTIONS, the one copy the screens' small sketches use too, so the arena and those sketches can't drift apart.
 */
import * as roughModule from 'roughjs'
import type { RoughCanvas } from 'roughjs/bin/canvas.js'
import type { Config } from 'roughjs/bin/core.js'
import type { Palette } from '../ui/tokens.ts'
import { SKETCH_OPTIONS } from '../screens/typed/sketchPaths.ts'
import { SKETCH_SIZE } from './sketches.ts'
import type { SketchShape } from './sketches.ts'

/** The one part of Rough.js the arena uses. */
type Rough = { canvas(canvas: HTMLCanvasElement, config?: Config): RoughCanvas }

/**
 * Rough.js's default export. Its package has no "type": "module", so the app config (bundler) and the test config (nodenext)
 * see the default one level apart; in the browser it is always the namespace's default, and this picks whichever level has canvas.
 */
const roughDefault = (roughModule as unknown as { default: Rough | { default: Rough } }).default
const rough: Rough = 'canvas' in roughDefault ? roughDefault : roughDefault.default

/** The dash pattern of a dashed shape, in sketch box units: drawn, then gap. */
const DASH = [7, 7]

/** Rough.js options for each fill a shape can ask for. */
type FillName = NonNullable<Extract<SketchShape, { points: number[] }>['fill']>

// Returns the Rough.js fill options for a fill name in the given palette.
function fillOptions(fill: FillName | undefined, palette: Palette): Record<string, unknown> {
  switch (fill) {
    case 'body':
      return { fill: palette.inkSoft, fillStyle: 'hachure', hachureGap: 7, fillWeight: 1.4 }
    case 'accent':
      return { fill: palette.accent, fillStyle: 'hachure', hachureGap: 6, fillWeight: 1.6 }
    case 'ink':
      return { fill: palette.ink, fillStyle: 'solid' }
    case 'paper':
      return { fill: palette.paper, fillStyle: 'solid' }
    default:
      return {}
  }
}

// Clears the canvas and draws every shape of the sketch, with each shape's wobble fixed by the seed.
export function drawSketch(canvas: HTMLCanvasElement, shapes: SketchShape[], palette: Palette, seed: number): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const scale = canvas.width / SKETCH_SIZE
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  const rc = rough.canvas(canvas)
  shapes.forEach((shape, i) => {
    const base = { ...SKETCH_OPTIONS, seed: seed + i + 1, stroke: palette.ink }
    if (shape.kind === 'eye') {
      rc.circle(shape.x, shape.y, shape.r * 2, { ...base, fill: palette.paper, fillStyle: 'solid' })
      rc.circle(shape.x + shape.r * 0.3, shape.y + shape.r * 0.2, shape.r, { ...base, roughness: 0.6, fill: palette.ink, fillStyle: 'solid' })
      return
    }
    const p = shape.points
    const look = shape.dashed ? { ...base, stroke: palette.inkSoft, strokeLineDash: DASH } : base
    const fill = fillOptions(shape.fill, palette)
    const opts = shape.dashed && shape.fill === 'body' ? { ...look, ...fill, hachureGap: 12, fillLineDash: DASH } : { ...look, ...fill }
    switch (shape.kind) {
      case 'ellipse':
        rc.ellipse(p[0], p[1], p[2], p[3], opts)
        break
      case 'circle':
        rc.circle(p[0], p[1], p[2], opts)
        break
      case 'line':
        rc.line(p[0], p[1], p[2], p[3], look)
        break
      case 'polygon':
        rc.polygon(pairs(p), opts)
        break
      case 'arc':
        rc.arc(p[0], p[1], p[2], p[3], p[4], p[5], shape.fill !== undefined, opts)
        break
    }
  })
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}

// Turns a flat list of numbers into [x, y] points.
function pairs(flat: number[]): [number, number][] {
  const points: [number, number][] = []
  for (let i = 0; i + 1 < flat.length; i += 2) points.push([flat[i], flat[i + 1]])
  return points
}
