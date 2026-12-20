/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.6
 * Intent: The hand-drawn look of every bug on all three floors and the senior dev, as a few simple shapes in a 256 by 256 box.
 * Decision: Shapes are plain data so a test can check they fit the box, and Rough.js turns them into wobbly pencil lines at draw time. Googly eyes on everything keep the bugs friendly rather than gross. The Off-by-One Spider has seven legs on purpose. The Indentation Imp is small and points, as if telling a line where to go; the Race Condition Rats are two rats side by side, one eye each in profile, so the pair still has the two googly eyes every face has. The Type Error Toad is round and lumpy with a fly it is counting; Scope Creep is a vine that started in its own box and has spilled out over the edge; the floor 2 spider is the floor 1 spider drawn again, shape for shape, with an egg sac beside it; the Spaghetti Code Hydra has three heads, two googly eyes each, on wavy noodle necks that loop into each other. No sketch uses the accent color, which is kept for the one thing to press. Version 1.3 (stage 5): the Stack Overflow Ogre is broad and holds a pile of four plates in its arms, the plates it stacks on the player; the Heisenbug is drawn faintly with a dashed outline, so it looks half there, and only its googly eyes are solid, which keeps it friendly and gives the eye something to find. A shape can ask to be dashed, which the draw code renders as a fainter dashed line. Version 1.4 (stage 5, Task 7): floor 3's typed bugs, from spec section 3. The Recursion Wraith is three wispy sheet ghosts in a row, tails flicking out to the right, each about two thirds the size of the one before and standing on the same floor, with a face each, like one call splitting into smaller and smaller copies. The Boilerplate Golem is five blocks stacked like lines of code, a scribbled line on each, with stubby arms and its eyes on the top block. The Dangling File Ghost is a page with a folded corner, its last lines showing under a sheet thrown over it, with the eyes on the sheet. The Memory Leak is a lumpy blob with three drips under it and a level water line across the bottom of the box with ripples below; the line is still here, and any rise is drawn by whoever shows it. Ghost and block shapes come from two small helpers so their numbers stay readable. Version 1.5 (stage 5, Task 8): the Memory Leak's water line sits at LEAK_WATER_Y, named here so the typed screen can tell the water (every shape from that line down) from the blob and raise it one level for each miss. Version 1.6 (stage 5, Task 10): the Rubber Duck gets a small sketch of its own, DUCK_SKETCH, for its note and its shop row. It is not an arena subject, so it sits apart from SKETCHES. It faces right in profile with one googly eye, like the rats, its body and head on paper with a solid ink beak and a wing line, so it reads at a few rem wide and never uses the accent.
 */
import type { ArenaSubject } from './types.ts'

/** The width and height of the box every sketch is drawn in. */
export const SKETCH_SIZE = 256

/** Where the Memory Leak's water line sits in its sketch before anything has missed; every shape from here down is water. */
export const LEAK_WATER_Y = 218

/**
 * One shape of a sketch. Points by kind: ellipse [cx, cy, width, height], circle [cx, cy, diameter],
 * line [x1, y1, x2, y2], polygon [x1, y1, x2, y2, ...], arc [cx, cy, width, height, start, stop] in radians.
 */
export type SketchShape =
  | { kind: 'ellipse' | 'circle' | 'line' | 'polygon' | 'arc'; points: number[]; fill?: 'body' | 'ink' | 'paper' | 'accent'; dashed?: boolean }
  | { kind: 'eye'; x: number; y: number; r: number }

// Makes a googly eye at (x, y) with radius r.
const eye = (x: number, y: number, r = 11): SketchShape => ({ kind: 'eye', x, y, r })
// Makes a straight pencil line.
const line = (x1: number, y1: number, x2: number, y2: number): SketchShape => ({ kind: 'line', points: [x1, y1, x2, y2] })
// Makes one half of a noodle wave: a half ellipse at (cx, cy), bulging right when right is true and left otherwise.
const wave = (cx: number, cy: number, w: number, h: number, right: boolean): SketchShape => ({
  kind: 'arc',
  points: right ? [cx, cy, w, h, -Math.PI / 2, Math.PI / 2] : [cx, cy, w, h, Math.PI / 2, (3 * Math.PI) / 2],
})

// Makes a dashed, faint copy of a shape, for a bug that is only half there.
const faint = (shape: SketchShape): SketchShape => (shape.kind === 'eye' ? shape : { ...shape, dashed: true })

/** The Off-by-One Spider, drawn once so the floor 2 spider can reuse it shape for shape. */
const SPIDER: SketchShape[] = [
  line(100, 130, 40, 90), line(98, 142, 30, 140), line(100, 154, 44, 196), line(110, 162, 84, 224),
  line(156, 130, 216, 90), line(158, 142, 226, 140), line(156, 154, 212, 196),
  { kind: 'circle', points: [128, 140, 92], fill: 'body' },
  { kind: 'line', points: [128, 94, 128, 20] },
  eye(112, 128), eye(144, 128),
]

/** The Heisenbug's body, legs and feelers before they are made faint: a round bug with a flicker mark on each side, as if it is shaking in and out of view. */
const HEISENBUG_BODY: SketchShape[] = [
  line(112, 72, 96, 36), line(144, 72, 160, 36),
  line(84, 160, 52, 184), line(172, 160, 204, 184), line(96, 184, 80, 216), line(160, 184, 176, 216),
  { kind: 'ellipse', points: [128, 156, 112, 92], fill: 'body' },
  { kind: 'circle', points: [128, 96, 60], fill: 'body' },
  { kind: 'arc', points: [128, 150, 212, 176, Math.PI * 0.85, Math.PI * 1.15] },
  { kind: 'arc', points: [128, 150, 212, 176, -Math.PI * 0.15, Math.PI * 0.15] },
]

// Makes a wispy ghost: a rounded dome w wide with its top at (cx, top), sides that narrow as they fall, and a ragged hem that flicks out into a tail at the bottom right, h tall in all.
function ghost(cx: number, top: number, w: number, h: number): SketchShape {
  const r = w / 2
  const dome = Array.from({ length: 9 }, (_, k) => {
    const a = Math.PI + (k * Math.PI) / 8
    return [cx + r * Math.cos(a), top + r + r * Math.sin(a)]
  })
  const tail = [
    [cx + r * 0.8, top + h * 0.7],
    [cx + r, top + h],
    [cx + r * 0.3, top + h * 0.86],
    [cx - r * 0.15, top + h * 0.95],
    [cx - r * 0.55, top + h * 0.84],
    [cx - r * 0.85, top + h * 0.9],
    [cx - r * 0.9, top + h * 0.6],
  ]
  return { kind: 'polygon', points: [...dome, ...tail].flat().map(Math.round), fill: 'body' }
}

// Makes a level rectangle from its left, top, right and bottom edges.
const block = (x1: number, y1: number, x2: number, y2: number): SketchShape => ({ kind: 'polygon', points: [x1, y1, x2, y1, x2, y2, x1, y2], fill: 'body' })

/** The Rubber Duck in profile, facing right: a paper body with a tail flick, a paper head over it, a solid ink beak, a wing line and one googly eye. */
export const DUCK_SKETCH: SketchShape[] = [
  { kind: 'polygon', points: [40, 168, 22, 118, 70, 140], fill: 'paper' },
  { kind: 'ellipse', points: [120, 170, 184, 104], fill: 'paper' },
  { kind: 'arc', points: [114, 160, 96, 56, 0.25, Math.PI - 0.25] },
  { kind: 'circle', points: [170, 90, 88], fill: 'paper' },
  { kind: 'polygon', points: [208, 86, 244, 98, 208, 110], fill: 'ink' },
  eye(178, 78, 12),
]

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
  offByOneSpider: SPIDER,
  spiderEggs: [
    ...SPIDER,
    line(152, 176, 176, 206),
    { kind: 'ellipse', points: [190, 224, 72, 44], fill: 'paper' },
    { kind: 'circle', points: [174, 222, 16], fill: 'body' },
    { kind: 'circle', points: [192, 214, 16], fill: 'body' },
    { kind: 'circle', points: [208, 228, 16], fill: 'body' },
  ],
  logicBomb: [
    { kind: 'circle', points: [120, 150, 150], fill: 'body' },
    { kind: 'polygon', points: [150, 66, 176, 52, 188, 74, 162, 88], fill: 'ink' },
    { kind: 'arc', points: [200, 60, 48, 48, Math.PI, 1.6 * Math.PI] },
    { kind: 'polygon', points: [180, 26, 188, 10, 196, 26, 212, 22, 200, 34, 204, 48, 190, 40, 176, 46, 182, 34, 170, 24], fill: 'paper' },
    eye(98, 140, 14), eye(142, 140, 14),
  ],
  typeErrorToad: [
    line(70, 204, 46, 232), line(46, 232, 30, 230), line(186, 204, 210, 232), line(210, 232, 226, 230),
    { kind: 'ellipse', points: [128, 164, 176, 104], fill: 'body' },
    { kind: 'circle', points: [96, 116, 48], fill: 'body' },
    { kind: 'circle', points: [160, 116, 48], fill: 'body' },
    { kind: 'circle', points: [72, 168, 18], fill: 'paper' },
    { kind: 'circle', points: [184, 176, 14], fill: 'paper' },
    { kind: 'circle', points: [140, 196, 16], fill: 'paper' },
    { kind: 'arc', points: [128, 150, 100, 36, 0, Math.PI] },
    { kind: 'circle', points: [222, 58, 10], fill: 'ink' },
    { kind: 'ellipse', points: [214, 48, 14, 9] },
    { kind: 'ellipse', points: [230, 48, 14, 9] },
    eye(96, 112, 12), eye(160, 112, 12),
  ],
  scopeCreep: [
    { kind: 'polygon', points: [32, 104, 144, 104, 144, 224, 32, 224] },
    line(64, 224, 80, 188), line(80, 188, 66, 156), line(66, 156, 98, 128),
    line(98, 128, 150, 112), line(150, 112, 182, 84), line(182, 84, 196, 70),
    line(96, 176, 168, 186), line(168, 186, 210, 166), line(210, 166, 236, 190),
    { kind: 'polygon', points: [80, 188, 112, 170, 100, 204], fill: 'body' },
    { kind: 'polygon', points: [98, 128, 100, 96, 126, 120], fill: 'body' },
    { kind: 'polygon', points: [168, 186, 178, 218, 202, 190], fill: 'body' },
    { kind: 'polygon', points: [210, 166, 238, 146, 236, 176], fill: 'body' },
    { kind: 'circle', points: [200, 52, 52], fill: 'body' },
    eye(190, 48, 9), eye(212, 48, 9),
  ],
  spaghettiHydra: [
    wave(72, 178, 34, 40, true), wave(72, 138, 34, 40, false),
    wave(128, 171, 34, 38, true), wave(128, 133, 34, 38, false), wave(128, 95, 34, 38, true),
    wave(184, 178, 34, 40, false), wave(184, 138, 34, 40, true),
    { kind: 'arc', points: [100, 142, 56, 30, 0, Math.PI] },
    { kind: 'arc', points: [156, 160, 56, 30, Math.PI, 2 * Math.PI] },
    { kind: 'ellipse', points: [128, 210, 148, 64], fill: 'body' },
    { kind: 'circle', points: [72, 96, 46], fill: 'body' },
    { kind: 'circle', points: [128, 56, 46], fill: 'body' },
    { kind: 'circle', points: [184, 96, 46], fill: 'body' },
    eye(63, 92, 7), eye(81, 92, 7),
    eye(119, 52, 7), eye(137, 52, 7),
    eye(175, 92, 7), eye(193, 92, 7),
  ],
  stackOverflowOgre: [
    line(96, 204, 88, 244), line(160, 204, 168, 244),
    { kind: 'ellipse', points: [128, 150, 196, 128], fill: 'body' },
    { kind: 'circle', points: [128, 70, 64], fill: 'body' },
    { kind: 'ellipse', points: [128, 186, 104, 20], fill: 'paper' },
    { kind: 'ellipse', points: [128, 168, 104, 20], fill: 'paper' },
    { kind: 'ellipse', points: [128, 150, 104, 20], fill: 'paper' },
    { kind: 'ellipse', points: [128, 132, 104, 20], fill: 'paper' },
    line(40, 132, 70, 190), line(70, 190, 80, 186),
    line(216, 132, 186, 190), line(186, 190, 176, 186),
    eye(116, 66, 10), eye(142, 66, 10),
  ],
  heisenbug: [...HEISENBUG_BODY.map(faint), eye(116, 94, 9), eye(140, 94, 9)],
  recursionWraith: [
    ghost(76, 52, 112, 160),
    ghost(170, 109, 72, 103),
    ghost(226, 155, 40, 57),
    eye(60, 98, 11), eye(92, 98, 11),
    eye(160, 140, 8), eye(181, 140, 8),
    eye(220, 172, 5), eye(233, 172, 5),
  ],
  boilerplateGolem: [
    line(64, 84, 30, 150), line(192, 84, 226, 150),
    block(100, 24, 156, 68),
    block(64, 68, 192, 108),
    block(72, 108, 184, 148),
    block(64, 148, 192, 188),
    block(84, 188, 172, 228),
    line(84, 88, 150, 88), line(92, 128, 136, 128), line(84, 168, 164, 168), line(102, 208, 142, 208),
    eye(116, 46, 9), eye(140, 46, 9),
  ],
  danglingFileGhost: [
    { kind: 'polygon', points: [80, 96, 176, 96, 200, 120, 200, 232, 80, 232], fill: 'paper' },
    line(176, 96, 176, 120), line(176, 120, 200, 120),
    line(96, 196, 184, 196), line(96, 212, 160, 212),
    { kind: 'polygon', points: [60, 160, 60, 72, 76, 40, 104, 24, 152, 24, 180, 40, 196, 72, 196, 160, 172, 176, 148, 160, 124, 176, 100, 160, 76, 176], fill: 'body' },
    eye(110, 80, 11), eye(146, 80, 11),
  ],
  memoryLeak: [
    {
      kind: 'polygon',
      points: [60, 150, 48, 110, 64, 64, 100, 40, 150, 38, 192, 60, 208, 104, 198, 150, 182, 176, 176, 154, 156, 160, 150, 186, 140, 160, 104, 164, 94, 180, 86, 158],
      fill: 'body',
    },
    { kind: 'ellipse', points: [94, 198, 10, 16], fill: 'ink' },
    { kind: 'ellipse', points: [150, 206, 12, 18], fill: 'ink' },
    { kind: 'ellipse', points: [182, 196, 8, 12], fill: 'ink' },
    { kind: 'arc', points: [128, 120, 56, 24, 0, Math.PI] },
    line(16, LEAK_WATER_Y, 240, LEAK_WATER_Y),
    { kind: 'arc', points: [56, 232, 48, 14, 0, Math.PI] },
    { kind: 'arc', points: [128, 232, 48, 14, 0, Math.PI] },
    { kind: 'arc', points: [200, 232, 48, 14, 0, Math.PI] },
    eye(106, 94, 12), eye(150, 94, 12),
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
