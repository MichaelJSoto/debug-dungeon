/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Draws the floor map's links between rooms as wobbly pencil lines, and says which ones are the path taken, the way ahead, or still out of reach.
 * Decision: Rough.js's generator makes plain SVG path data with no page or canvas needed, so React renders the lines and tests can check them in Node. Each line's wobble is seeded from its two room ids, so a map looks the same every time it is drawn.
 */
import * as roughModule from 'roughjs'
import type { RoughGenerator } from 'roughjs/bin/generator.js'
import type { Floor } from '../../core/floor.ts'
import type { MapSpot } from './layoutMap.ts'

/** The one part of Rough.js the map uses. */
type Rough = { generator(): RoughGenerator }

/** Rough.js's default export, picked the same way as in the arena, since its package sits one level apart in the app and test configs. */
const roughDefault = (roughModule as unknown as { default: Rough | { default: Rough } }).default
const rough: Rough = 'generator' in roughDefault ? roughDefault : roughDefault.default

/** How a line reads: the path already walked, a way the player can go now, or a link not reachable yet. */
export type LineState = 'taken' | 'ahead' | 'open'

/** One drawn link between two rooms. */
export interface MapLine {
  from: string
  to: string
  state: LineState
  d: string
}

// Turns two room ids into a steady Rough.js seed, so a line wobbles the same way on every draw.
function lineSeed(from: string, to: string): number {
  let hash = 7
  for (const ch of `${from}>${to}`) hash = (hash * 31 + ch.charCodeAt(0)) % 2_147_483_647
  return hash + 1
}

// Says how a link reads, given the rooms visited and the room the player stands in.
function lineState(from: string, to: string, visited: readonly string[], current: string | null): LineState {
  if (visited.includes(from) && visited.includes(to)) return 'taken'
  if (from === current) return 'ahead'
  return 'open'
}

// Draws every link on the floor in the map's 0 to 100 box.
export function mapLines(floor: Floor, spots: readonly MapSpot[], visited: readonly string[], current: string | null): MapLine[] {
  const gen = rough.generator()
  const at = new Map(spots.map((s) => [s.id, s]))
  const lines: MapLine[] = []
  for (const room of floor.rooms) {
    const a = at.get(room.id)
    if (a === undefined) continue
    for (const to of room.next) {
      const b = at.get(to)
      if (b === undefined) continue
      const drawn = gen.line(a.x, a.y, b.x, b.y, { seed: lineSeed(room.id, to), roughness: 0.7, bowing: 1.2 })
      const d = gen
        .toPaths(drawn)
        .map((p) => p.d)
        .join(' ')
      lines.push({ from: room.id, to, state: lineState(room.id, to, visited, current), d })
    }
  }
  return lines
}
