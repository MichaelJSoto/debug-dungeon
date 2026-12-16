/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: The hand-drawn look of every bug and the senior dev, as a few simple shapes in a 256 by 256 box.
 * Decision: Shapes are plain data so a test can check they fit the box, and Rough.js turns them into wobbly pencil lines at draw time. Googly eyes on everything keep the bugs friendly rather than gross. The Off-by-One Spider has seven legs on purpose. The Indentation Imp is small and points, as if telling a line where to go; the Race Condition Rats are two rats side by side, one eye each in profile, so the pair still has the two googly eyes every sketch has. No sketch uses the accent color, which is kept for the one thing to press.
 */
import type { ArenaSubject } from './types.ts'

/** The width and height of the box every sketch is drawn in. */
export const SKETCH_SIZE = 256

/**
 * One shape of a sketch. Points by kind: ellipse [cx, cy, width, height], circle [cx, cy, diameter],
 * line [x1, y1, x2, y2], polygon [x1, y1, x2, y2, ...], arc [cx, cy, width, height, start, stop] in radians.
 */
export type SketchShape =
  | { kind: 'ellipse' | 'circle' | 'line' | 'polygon' | 'arc'; points: number[]; fill?: 'body' | 'ink' | 'paper' | 'accent' }
  | { kind: 'eye'; x: number; y: number; r: number }

// Makes a googly eye at (x, y) with radius r.
const eye = (x: number, y: number, r = 11): SketchShape => ({ kind: 'eye', x, y, r })
// Makes a straight pencil line.
const line = (x1: number, y1: number, x2: number, y2: number): SketchShape => ({ kind: 'line', points: [x1, y1, x2, y2] })

/** The sketch for every subject the arena can show. */
export const SKETCHES: Record<ArenaSubject, SketchShape[]> = {
  nullPointerBeetle: [
    line(96, 150, 60, 186), line(128, 160, 128, 204), line(160, 150, 196, 186),
    line(92, 118, 52, 110), line(164, 118, 204, 110),
    { kind: 'ellipse', points: [128, 140, 140, 100], fill: 'body' },
    line(128, 92, 128, 188),
    { kind: 'circle', points: [128, 84, 64], fill: 'body' },
    line(112, 58, 94, 30), line(144, 58, 162, 30),
    eye(114, 80), eye(142, 80),
  ],
  syntaxSlug: [
    { kind: 'polygon', points: [40, 190, 70, 150, 150, 140, 200, 130, 222, 160, 214, 190], fill: 'body' },
    line(196, 136, 184, 86), line(212, 140, 220, 92),
    { kind: 'arc', points: [120, 190, 120, 30, Math.PI, 2 * Math.PI] },
    eye(184, 80, 10), eye(220, 86, 10),
  ],
  typoTermite: [
    line(76, 160, 60, 196), line(128, 164, 128, 204), line(176, 160, 196, 196),
    { kind: 'circle', points: [76, 140, 64], fill: 'body' },
    { kind: 'circle', points: [128, 140, 56], fill: 'body' },
    { kind: 'circle', points: [180, 132, 60], fill: 'body' },
    line(206, 138, 230, 150), line(206, 124, 232, 116),
    eye(168, 118, 10), eye(192, 118, 10),
  ],
  infiniteLoopMoth: [
    { kind: 'polygon', points: [120, 110, 40, 50, 24, 150, 116, 150], fill: 'body' },
    { kind: 'polygon', points: [136, 110, 216, 50, 232, 150, 140, 150], fill: 'body' },
    { kind: 'ellipse', points: [128, 136, 40, 112], fill: 'body' },
    { kind: 'arc', points: [104, 60, 40, 40, Math.PI, 2 * Math.PI] },
    { kind: 'arc', points: [152, 60, 40, 40, Math.PI, 2 * Math.PI] },
    eye(118, 96, 9), eye(138, 96, 9),
  ],
  indentationImp: [
    line(116, 186, 108, 214), line(140, 186, 148, 214),
    line(96, 152, 72, 178),
    line(158, 148, 206, 122), line(206, 122, 228, 116),
    { kind: 'ellipse', points: [128, 160, 72, 64], fill: 'body' },
    { kind: 'circle', points: [128, 112, 60], fill: 'body' },
    { kind: 'polygon', points: [106, 90, 98, 60, 118, 84], fill: 'ink' },
    { kind: 'polygon', points: [150, 90, 158, 60, 138, 84], fill: 'ink' },
    eye(116, 110, 9), eye(142, 110, 9),
  ],
  raceConditionRats: [
    line(130, 148, 104, 126),
    line(156, 168, 152, 190), line(190, 168, 194, 190),
    { kind: 'ellipse', points: [172, 146, 92, 52], fill: 'body' },
    { kind: 'polygon', points: [204, 128, 242, 142, 208, 160], fill: 'body' },
    { kind: 'circle', points: [200, 122, 22], fill: 'paper' },
    line(30, 178, 6, 156),
    line(56, 200, 52, 220), line(90, 200, 94, 220),
    { kind: 'ellipse', points: [72, 176, 92, 52], fill: 'body' },
    { kind: 'polygon', points: [104, 158, 142, 172, 108, 190], fill: 'body' },
    { kind: 'circle', points: [100, 152, 22], fill: 'paper' },
    eye(216, 140, 7), eye(116, 170, 7),
  ],
  offByOneSpider: [
    line(100, 130, 40, 90), line(98, 142, 30, 140), line(100, 154, 44, 196), line(110, 162, 84, 224),
    line(156, 130, 216, 90), line(158, 142, 226, 140), line(156, 154, 212, 196),
    { kind: 'circle', points: [128, 140, 92], fill: 'body' },
    { kind: 'line', points: [128, 94, 128, 20] },
    eye(112, 128), eye(144, 128),
  ],
  logicBomb: [
    { kind: 'circle', points: [120, 150, 150], fill: 'body' },
    { kind: 'polygon', points: [150, 66, 176, 52, 188, 74, 162, 88], fill: 'ink' },
    { kind: 'arc', points: [200, 60, 48, 48, Math.PI, 1.6 * Math.PI] },
    { kind: 'polygon', points: [180, 26, 188, 10, 196, 26, 212, 22, 200, 34, 204, 48, 190, 40, 176, 46, 182, 34, 170, 24], fill: 'paper' },
    eye(98, 140, 14), eye(142, 140, 14),
  ],
  seniorDev: [
    { kind: 'polygon', points: [64, 248, 80, 168, 128, 150, 176, 168, 192, 248], fill: 'body' },
    { kind: 'circle', points: [128, 104, 88], fill: 'paper' },
    { kind: 'arc', points: [128, 96, 92, 72, Math.PI, 2 * Math.PI], fill: 'ink' },
    { kind: 'ellipse', points: [210, 210, 34, 40], fill: 'paper' },
    { kind: 'arc', points: [230, 210, 20, 20, -Math.PI / 2, Math.PI / 2] },
    eye(112, 108, 9), eye(144, 108, 9),
  ],
}

// Returns a shape's box as [minX, minY, maxX, maxY], from its real edges.
export function sketchBounds(shape: SketchShape): [number, number, number, number] {
  if (shape.kind === 'eye') return [shape.x - shape.r, shape.y - shape.r, shape.x + shape.r, shape.y + shape.r]
  const p = shape.points
  switch (shape.kind) {
    case 'ellipse':
    case 'arc':
      return [p[0] - p[2] / 2, p[1] - p[3] / 2, p[0] + p[2] / 2, p[1] + p[3] / 2]
    case 'circle':
      return [p[0] - p[2] / 2, p[1] - p[2] / 2, p[0] + p[2] / 2, p[1] + p[2] / 2]
    case 'line':
    case 'polygon': {
      const xs = p.filter((_, i) => i % 2 === 0)
      const ys = p.filter((_, i) => i % 2 === 1)
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    }
  }
}
