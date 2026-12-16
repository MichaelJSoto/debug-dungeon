/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: Builds floor maps: the seeded 8-room floors (floor 1 and floor 2) and the fixed tutorial floor.
 * Decision: Rows are joined by link patterns picked from a list where every room ahead has a way in, so every map is valid by construction and still varies with the seed. A room's bug is any bug, card or typed (AnyBugId from bugs.ts). Both floors are built by the same code from a small plan (which bugs fight, which elites, which boss, an id prefix), so floor 2 has floor 1's shape; floor 2's room ids start with f2-, because each room's fight and offers fork the run's seed by room id and the prefix keeps the two floors' streams apart. Floor 1's plan has one elite, so it draws nothing for it and its maps stay byte for byte what they were before floor 2, which keeps old run logs walking the same rooms. A floor 2 room holding a floor 1 bug is marked tough, and the game flow fights toughen(bug) there; floor 1 rooms never carry the mark at all.
 */
import type { Rng } from './rng.ts'
import type { AnyBugId, BugId, TypedBugId } from './bugs.ts'

/** What a room holds. A typed room is a typed round and is only used by the tutorial floor. */
export type RoomKind = 'fight' | 'elite' | 'shop' | 'rest' | 'mystery' | 'boss' | 'typed'

/** One room on the floor map and the rooms the player can go to from it. */
export interface Room {
  id: string
  kind: RoomKind
  bugId?: AnyBugId
  /** True for a floor 2 room whose floor 1 bug is fought as its tougher copy. */
  tough?: boolean
  next: string[]
  challengeIds?: string[]
}

/** A floor map: its rooms, where the player starts and which room is the boss. */
export interface Floor {
  rooms: Room[]
  startId: string
  bossId: string
}

/** A bug a normal room can hold, and whether it is the tougher floor 2 copy. */
interface Fighter {
  bugId: BugId
  tough?: true
}

/** A typed bug and the challenges its room asks for. */
interface TypedFoe {
  bugId: TypedBugId
  challengeIds: readonly string[]
}

/** Everything that makes one floor different from another: its room id prefix, normal fights, elites and boss. */
interface FloorPlan {
  prefix: string
  fights: readonly Fighter[]
  elites: readonly TypedFoe[]
  boss: TypedFoe
}

const LOGIC_BOMB: TypedFoe = { bugId: 'logicBomb', challengeIds: ['bomb-1', 'bomb-2', 'bomb-3'] }

/** The two seeded floors. Floor 2 fights the two new card bugs and tougher copies of the four floor 1 bugs. */
const PLANS: Record<1 | 2, FloorPlan> = {
  1: {
    prefix: '',
    fights: [{ bugId: 'nullPointerBeetle' }, { bugId: 'syntaxSlug' }, { bugId: 'typoTermite' }, { bugId: 'infiniteLoopMoth' }],
    elites: [{ bugId: 'offByOneSpider', challengeIds: ['spider-range'] }],
    boss: LOGIC_BOMB,
  },
  2: {
    prefix: 'f2-',
    fights: [
      { bugId: 'indentationImp' },
      { bugId: 'raceConditionRats' },
      { bugId: 'nullPointerBeetle', tough: true },
      { bugId: 'syntaxSlug', tough: true },
      { bugId: 'typoTermite', tough: true },
      { bugId: 'infiniteLoopMoth', tough: true },
    ],
    elites: [
      { bugId: 'typeErrorToad', challengeIds: ['toad-flies'] },
      { bugId: 'scopeCreep', challengeIds: ['creep-grow'] },
      { bugId: 'spiderEggs', challengeIds: ['spider-eggs'] },
    ],
    boss: { bugId: 'spaghettiHydra', challengeIds: ['hydra-1', 'hydra-2', 'hydra-3'] },
  },
}

const CHOICE_KINDS: readonly RoomKind[] = ['elite', 'shop', 'rest', 'mystery', 'fight', 'fight']
const ROWS: readonly (readonly [string, string])[] = [
  ['r1a', 'r1b'],
  ['r2a', 'r2b'],
  ['r3a', 'r3b'],
]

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

// Builds a typed room (an elite or a boss) for one typed bug and its challenges.
function typedRoom(id: string, kind: RoomKind, foe: TypedFoe): Room {
  return { id, kind, bugId: foe.bugId, next: [], challengeIds: [...foe.challengeIds] }
}

// Builds a normal fight room with a bug drawn from the plan; only a tough draw adds the tough mark.
function fightRoom(id: string, kind: RoomKind, plan: FloorPlan, rng: Rng): Room {
  const fighter = rng.pick(plan.fights)
  return fighter.tough ? { id, kind, bugId: fighter.bugId, tough: true, next: [] } : { id, kind, bugId: fighter.bugId, next: [] }
}

// Builds a seeded floor: a start fight, three rows of two choices, then the boss. Only 8 rooms is supported; floor defaults to 1.
export function generateFloor(rng: Rng, opts: { rooms: number; floor?: 1 | 2 }): Floor {
  if (opts.rooms !== 8) {
    throw new Error(`generateFloor only supports 8 rooms, got ${opts.rooms}`)
  }
  const plan = PLANS[opts.floor ?? 1]
  // Gives a room its id on this floor: the plan's prefix and the room's name.
  const id = (name: string) => plan.prefix + name

  const kinds = rng.shuffle(CHOICE_KINDS)
  const choiceIds = ROWS.flat()
  const choices: Room[] = choiceIds.map((name, i) => {
    const kind = kinds[i]
    // A floor with one elite draws nothing for it, so floor 1 uses its random stream exactly as it always did.
    if (kind === 'elite') return typedRoom(id(name), kind, plan.elites.length === 1 ? plan.elites[0] : rng.pick(plan.elites))
    if (kind === 'fight' || kind === 'mystery') return fightRoom(id(name), kind, plan, rng)
    return { id: id(name), kind, next: [] }
  })
  const byId = new Map(choices.map((room) => [room.id, room]))

  for (let row = 0; row < ROWS.length - 1; row++) {
    const ahead = ROWS[row + 1]
    const pattern = rng.pick(LINK_PATTERNS)
    ROWS[row].forEach((name, i) => {
      ;(byId.get(id(name)) as Room).next = pattern[i].map((slot) => id(ahead[slot]))
    })
  }
  for (const name of ROWS[ROWS.length - 1]) (byId.get(id(name)) as Room).next = [id('boss')]

  const start: Room = { ...fightRoom(id('start'), 'fight', plan, rng), next: ROWS[0].map(id) }
  return { rooms: [start, ...choices, typedRoom(id('boss'), 'boss', plan.boss)], startId: id('start'), bossId: id('boss') }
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
  const rooms: Room[] = [...chain.map((room) => ({ ...room, next: [] as string[] })), typedRoom('boss', 'boss', LOGIC_BOMB)]
  rooms.forEach((room, i) => {
    if (i < rooms.length - 1) room.next = [rooms[i + 1].id]
  })
  return { rooms, startId: rooms[0].id, bossId: 'boss' }
}
