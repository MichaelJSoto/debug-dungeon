/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: The Stack Overflow Ogre's plates on the player's side of the fight screen: the count in words ("2 plates", "1 plate") beside a small hand-drawn stack, and nothing at all with no plates.
 * Decision: The words carry the meaning and the stack is decoration, hidden from screen readers, so nothing depends on the picture or on color: the plates are drawn in ink on paper like the rest of the sketchbook, never in the accent, which stays on End turn. The stack is drawn with Rough.js's path generator into a small SVG, so it wobbles like the arena's pencil lines without a canvas, follows the theme through currentColor and the paper variable, and keeps its shape in high contrast. Each plate's wobble is fixed by its place in the pile, so a plate never redraws differently when another lands on it, and the paths are worked out once per place and kept. At most six plates are drawn, which is more than an Ogre stacks before a Topple; past that the words still give the real count. A new plate drops in over 200 ms and eases out; reduced motion stops that through the app's global rule, so the pile then simply shows the new count. Rough.js already loads with the arena, so the fight screen shares that chunk and the first screen never downloads it.
 */
import * as roughModule from 'roughjs'
import type { RoughGenerator } from 'roughjs/bin/generator.js'

/** The one part of Rough.js the pile uses. */
type Rough = { generator(): RoughGenerator }

/** Rough.js's default export, one level apart between the app build and the tests, as in the arena's drawSketch. */
const roughDefault = (roughModule as unknown as { default: Rough | { default: Rough } }).default
const rough: Rough = 'generator' in roughDefault ? roughDefault : roughDefault.default

/** The most plates the stack draws; the words give any count past it. */
const MOST_DRAWN = 6

/** The drawing box, in SVG units: 48 wide, tall enough for six plates. */
const BOX = 48

/** One plate's pencil paths: the paper that fills it and the ink line around it. */
interface PlatePaths {
  fill: string[]
  ink: string[]
}

/** Paths already worked out, by the plate's place in the pile from the bottom. */
const drawn = new Map<number, PlatePaths>()

// Works out the pencil paths for the plate at a place in the pile (0 is the bottom), once, with a wobble fixed by that place.
function platePaths(place: number): PlatePaths {
  const known = drawn.get(place)
  if (known) return known
  const generator = rough.generator()
  const y = BOX - 6 - place * 6
  const x = BOX / 2 + (place % 2 === 0 ? -1 : 1)
  const shape = generator.ellipse(x, y, 38, 8, { seed: place + 1, roughness: 0.9, bowing: 1, strokeWidth: 1.6, fill: 'paper', fillStyle: 'solid' })
  const paths: PlatePaths = { fill: [], ink: [] }
  for (const set of shape.sets) {
    const d = generator.opsToPath(set)
    if (set.type === 'fillPath') paths.fill.push(d)
    else if (set.type === 'path') paths.ink.push(d)
  }
  drawn.set(place, paths)
  return paths
}

// Renders the plate pile, or nothing when the player carries no plates.
export function PlatePile({ plates }: { plates: number }) {
  if (plates <= 0) return null
  const shown = Math.min(plates, MOST_DRAWN)
  return (
    <p className="plate-pile">
      <svg className="plate-stack" viewBox={`0 0 ${BOX} ${BOX}`} aria-hidden="true" focusable="false">
        {Array.from({ length: shown }, (_, place) => {
          const paths = platePaths(place)
          return (
            <g key={place} data-plate={place}>
              {paths.fill.map((d, i) => (
                <path key={`f${i}`} d={d} className="plate-paper" />
              ))}
              {paths.ink.map((d, i) => (
                <path key={`i${i}`} d={d} className="plate-ink" />
              ))}
            </g>
          )
        })}
      </svg>
      <span>
        {plates} {plates === 1 ? 'plate' : 'plates'}
      </span>
    </p>
  )
}
