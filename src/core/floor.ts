/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Builds floor maps: the seeded 8-room floor of choices and the fixed tutorial floor.
 * Decision: Rows are joined by link patterns picked from a list where every room ahead has a way in, so every map is valid by construction and still varies with the seed. A room's bug is any bug, card or typed (AnyBugId from bugs.ts).
 */
import type { Rng } from './rng.ts'
import type { AnyBugId, BugId } from './bugs.ts'

/** What a room holds. A typed room is a typed round and is only used by the tutorial floor. */
export type RoomKind = 'fight' | 'elite' | 'shop' | 'rest' | 'mystery' | 'boss' | 'typed'

/** One room on the floor map and the rooms the player can go to from it. */
export interface Room {
  id: string
  kind: RoomKind
  bugId?: AnyBugId
  next: string[]
  challengeIds?: string[]
}

/** A floor map: its rooms, where the player starts and which room is the boss. */
export interface Floor {
  rooms: Room[]
  startId: string
  bossId: string
}

const FLOOR_1_BUGS: readonly BugId[] = ['nullPointerBeetle', 'syntaxSlug', 'typoTermite', 'infiniteLoopMoth']
const CHOICE_KINDS: readonly RoomKind[] = ['elite', 'shop', 'rest', 'mystery', 'fight', 'fight']
const ROWS: readonly (readonly [string, string])[] = [
  ['r1a', 'r1b'],
  ['r2a', 'r2b'],
  ['r3a', 'r3b'],
]
const BOSS_CHALLENGES: readonly string[] = ['bomb-1', 'bomb-2', 'bomb-3']

// Ways to link a row of two rooms to the two rooms ahead (0 is the first room ahead, 1 the second); each one gives both rooms ahead a way in.
const LINK_PATTERNS: readonly (readonly [readonly number[], readonly number[]])[] = [
  [[0], [1]],
  [[1], [0]],
  [[0, 1], [0]],
  [[0, 1], [1]],
  [[0], [0, 1]],
  [[1], [0, 1]],
  [[0, 1], [0, 1]],
]

// Builds the boss room, which is the same on every floor in Stage 1.
function bossRoom(id: string): Room {
  return { id, kind: 'boss', bugId: 'logicBomb', next: [], challengeIds: [...BOSS_CHALLENGES] }
}

// Builds a seeded floor: a start fight, three rows of two choices, then the boss. Only 8 rooms is supported in Stage 1.
export function generateFloor(rng: Rng, opts: { rooms: number }): Floor {
  if (opts.rooms !== 8) {
    throw new Error(`generateFloor only supports 8 rooms in Stage 1, got ${opts.rooms}`)
  }

  const kinds = rng.shuffle(CHOICE_KINDS)
  const choiceIds = ROWS.flat()
  const choices: Room[] = choiceIds.map((id, i) => {
    const kind = kinds[i]
    if (kind === 'elite') return { id, kind, bugId: 'offByOneSpider', next: [], challengeIds: ['spider-range'] }
    if (kind === 'fight' || kind === 'mystery') return { id, kind, bugId: rng.pick(FLOOR_1_BUGS), next: [] }
    return { id, kind, next: [] }
  })
  const byId = new Map(choices.map((room) => [room.id, room]))

  for (let row = 0; row < ROWS.length - 1; row++) {
    const ahead = ROWS[row + 1]
    const pattern = rng.pick(LINK_PATTERNS)
    ROWS[row].forEach((id, i) => {
      ;(byId.get(id) as Room).next = pattern[i].map((slot) => ahead[slot])
    })
  }
  for (const id of ROWS[ROWS.length - 1]) (byId.get(id) as Room).next = ['boss']

  const start: Room = { id: 'start', kind: 'fight', bugId: rng.pick(FLOOR_1_BUGS), next: [...ROWS[0]] }
  return { rooms: [start, ...choices, bossRoom('boss')], startId: 'start', bossId: 'boss' }
}

// Builds the fixed tutorial floor as a straight chain; a fresh copy every call so callers can change it safely.
export function tutorialFloor(): Floor {
  const chain: Omit<Room, 'next'>[] = [
    { id: 'tut-moth', kind: 'fight', bugId: 'infiniteLoopMoth' },
    { id: 'tut-t1', kind: 'typed', challengeIds: ['tutorial-t1'] },
    { id: 'tut-beetle', kind: 'fight', bugId: 'nullPointerBeetle' },
    { id: 'tut-t2', kind: 'typed', challengeIds: ['tutorial-t2'] },
    { id: 'tut-t3', kind: 'typed', challengeIds: ['tutorial-t3'] },
    { id: 'tut-rest', kind: 'rest' },
  ]
  const rooms: Room[] = [...chain.map((room) => ({ ...room, next: [] as string[] })), bossRoom('boss')]
  rooms.forEach((room, i) => {
    if (i < rooms.length - 1) room.next = [rooms[i + 1].id]
  })
  return { rooms, startId: rooms[0].id, bossId: 'boss' }
}
