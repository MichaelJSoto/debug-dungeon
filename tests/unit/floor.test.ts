/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.3
 * Intent: Unit tests for floor generation (floor 1, floor 2, floor 3) and the fixed tutorial floor.
 * Decision: Shape rules are checked across 500 seeds, so a layout bug that only shows on some seeds still fails the suite. Version 1.2 (stage 5, Task 8): floor 3 is checked against its own plan the way floor 2 is, and a floor 2 map written down from v0.4.0 (commit 0c9b1a8) holds floor 2 byte for byte beside floor 1's, so adding floor 3 can't move a room of either. Version 1.3 (stage 5, Task 12 fix round 1): floor 3 fights the Imp and the Rats at floor 2 strength, so none of its rooms is tough.
 */
import { expect, test } from 'vitest'
import { createRng } from '../../src/core/rng.ts'
import { generateFloor, tutorialFloor, type Floor, type Room } from '../../src/core/floor.ts'

const SEEDS = 500
const FLOOR_1_BUGS = ['nullPointerBeetle', 'syntaxSlug', 'typoTermite', 'infiniteLoopMoth']

// Builds the 8-room floor for test seed i.
function floorFor(i: number): Floor {
  return generateFloor(createRng('floor-' + i), { rooms: 8 })
}

// Returns the ids of every room reachable from the given room by following next links.
function reachableFrom(floor: Floor, fromId: string): Set<string> {
  const byId = new Map(floor.rooms.map((room) => [room.id, room]))
  const seen = new Set<string>([fromId])
  const queue = [fromId]
  while (queue.length > 0) {
    const room = byId.get(queue.shift() as string) as Room
    for (const nextId of room.next) {
      if (!seen.has(nextId)) {
        seen.add(nextId)
        queue.push(nextId)
      }
    }
  }
  return seen
}

// Counts the rooms of one kind on a floor.
function countKind(floor: Floor, kind: Room['kind']): number {
  return floor.rooms.filter((room) => room.kind === kind).length
}

// Checks room counts, bugs and challenge ids on 500 seeds, and that unsupported sizes throw.
test('8-room floor has the required room counts for 500 seeds', () => {
  for (let i = 0; i < SEEDS; i++) {
    const floor = floorFor(i)
    expect(floor.rooms).toHaveLength(8)
    expect(new Set(floor.rooms.map((room) => room.id)).size).toBe(8)

    expect(countKind(floor, 'elite')).toBe(1)
    expect(countKind(floor, 'shop')).toBe(1)
    expect(countKind(floor, 'rest')).toBe(1)
    expect(countKind(floor, 'boss')).toBe(1)
    expect(countKind(floor, 'typed')).toBe(0)
    expect(countKind(floor, 'fight')).toBeGreaterThanOrEqual(3)
    expect(countKind(floor, 'fight') + countKind(floor, 'mystery')).toBe(4)

    const start = floor.rooms[0]
    expect(start.id).toBe(floor.startId)
    expect(start.kind).toBe('fight')

    const boss = floor.rooms[floor.rooms.length - 1]
    expect(boss).toEqual({
      id: floor.bossId,
      kind: 'boss',
      bugId: 'logicBomb',
      next: [],
      challengeIds: ['bomb-1', 'bomb-2', 'bomb-3'],
    })

    const elite = floor.rooms.find((room) => room.kind === 'elite') as Room
    expect(elite.bugId).toBe('offByOneSpider')
    expect(elite.challengeIds).toEqual(['spider-range'])

    for (const room of floor.rooms) {
      if (room.kind === 'fight' || room.kind === 'mystery') {
        expect(FLOOR_1_BUGS).toContain(room.bugId)
      }
      if (room.kind === 'shop' || room.kind === 'rest') {
        expect(room.bugId).toBeUndefined()
      }
    }
  }
  expect(() => generateFloor(createRng('floor-x'), { rooms: 7 })).toThrow(/8 rooms/)
})

// Checks on 500 seeds that the boss is reachable from every room and every room is reachable from the start.
test('every room can reach the boss for 500 seeds', () => {
  for (let i = 0; i < SEEDS; i++) {
    const floor = floorFor(i)
    const ids = floor.rooms.map((room) => room.id)
    for (const room of floor.rooms) {
      for (const nextId of room.next) expect(ids).toContain(nextId)
      expect(reachableFrom(floor, room.id).has(floor.bossId)).toBe(true)
    }
    expect([...reachableFrom(floor, floor.startId)].sort()).toEqual([...ids].sort())
  }
})

// Checks that one seed always builds a deep-equal floor and that different seeds give different maps.
test('same seed gives the same floor', () => {
  expect(generateFloor(createRng('floor-7'), { rooms: 8 })).toEqual(
    generateFloor(createRng('floor-7'), { rooms: 8 }),
  )
  const distinct = new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(floorFor(i))))
  expect(distinct.size).toBeGreaterThan(1)
})

// Checks the fixed tutorial chain, that each call returns a fresh copy, and that t1, t2 and t3 come before the boss.
test('tutorial floor is identical every call and lists t1, t2, t3 before the boss', () => {
  const a = tutorialFloor()
  const b = tutorialFloor()
  expect(a).toEqual(b)
  expect(a).not.toBe(b)
  expect(a.rooms).not.toBe(b.rooms)

  expect(a.rooms.map((room) => [room.kind, room.bugId ?? null, room.challengeIds ?? null])).toEqual([
    ['fight', 'infiniteLoopMoth', null],
    ['typed', null, ['tutorial-t1']],
    ['fight', 'nullPointerBeetle', null],
    ['typed', null, ['tutorial-t2']],
    ['typed', null, ['tutorial-t3']],
    ['rest', null, null],
    ['boss', 'logicBomb', ['bomb-1', 'bomb-2', 'bomb-3']],
  ])
  expect(a.startId).toBe(a.rooms[0].id)
  expect(a.bossId).toBe(a.rooms[a.rooms.length - 1].id)
  a.rooms.forEach((room, i) => {
    expect(room.next).toEqual(i < a.rooms.length - 1 ? [a.rooms[i + 1].id] : [])
  })

  const order = a.rooms.flatMap((room) => room.challengeIds ?? [])
  const bossAt = order.indexOf('bomb-1')
  for (const id of ['tutorial-t1', 'tutorial-t2', 'tutorial-t3']) {
    expect(order.indexOf(id)).toBeGreaterThanOrEqual(0)
    expect(order.indexOf(id)).toBeLessThan(bossAt)
  }

  a.rooms[0].next.push('changed')
  expect(tutorialFloor()).toEqual(b)
})

/** The floor 2 normal fights: the two new card bugs as they are, and the four floor 1 bugs as tougher copies. */
const FLOOR_2_FIGHTS = [
  'indentationImp:plain',
  'raceConditionRats:plain',
  'nullPointerBeetle:tough',
  'syntaxSlug:tough',
  'typoTermite:tough',
  'infiniteLoopMoth:tough',
]

/** The floor 2 elites and the one challenge each brings. */
const FLOOR_2_ELITES: Record<string, string[]> = {
  typeErrorToad: ['toad-flies'],
  scopeCreep: ['creep-grow'],
  spiderEggs: ['spider-eggs'],
}

// Builds the floor 2 map for test seed i, forked the way a run forks it.
function floor2For(i: number): Floor {
  return generateFloor(createRng('run-' + i).fork('floor:2'), { rooms: 8, floor: 2 })
}

// Checks floor 2 is seeded, every id starts f2-, its rooms follow the floor 2 tables and every room still reaches the Hydra.
test('floor2IsSeededAndPrefixed', () => {
  expect(floor2For(3)).toEqual(floor2For(3))
  expect(new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(floor2For(i)))).size).toBeGreaterThan(1)
  const elitesSeen = new Set<string>()
  const fightsSeen = new Set<string>()
  for (let i = 0; i < SEEDS; i++) {
    const floor = floor2For(i)
    expect(floor.rooms).toHaveLength(8)
    expect(floor.startId).toBe('f2-start')
    expect(floor.bossId).toBe('f2-boss')
    for (const room of floor.rooms) {
      expect(room.id.startsWith('f2-')).toBe(true)
      for (const next of room.next) expect(next.startsWith('f2-')).toBe(true)
      expect(reachableFrom(floor, room.id).has(floor.bossId)).toBe(true)
      if (room.kind === 'fight' || room.kind === 'mystery') {
        const entry = `${room.bugId}:${room.tough ? 'tough' : 'plain'}`
        expect(FLOOR_2_FIGHTS).toContain(entry)
        fightsSeen.add(entry)
      } else {
        expect(room.tough).toBeUndefined()
      }
    }
    expect(countKind(floor, 'elite')).toBe(1)
    expect(countKind(floor, 'shop')).toBe(1)
    expect(countKind(floor, 'rest')).toBe(1)
    const elite = floor.rooms.find((room) => room.kind === 'elite') as Room
    expect(elite.challengeIds).toEqual(FLOOR_2_ELITES[elite.bugId as string])
    elitesSeen.add(elite.bugId as string)
    expect(floor.rooms[floor.rooms.length - 1]).toEqual({
      id: 'f2-boss',
      kind: 'boss',
      bugId: 'spaghettiHydra',
      next: [],
      challengeIds: ['hydra-1', 'hydra-2', 'hydra-3'],
    })
  }
  expect([...elitesSeen].sort()).toEqual(Object.keys(FLOOR_2_ELITES).sort())
  expect([...fightsSeen].sort()).toEqual([...FLOOR_2_FIGHTS].sort())
})

// Checks floor 1 is untouched by the floor option: the same seed gives the same floor with or without floor: 1, and no room is marked tough.
test('floor 1 is the same with or without the floor option', () => {
  for (let i = 0; i < 50; i++) {
    const plain = floorFor(i)
    expect(generateFloor(createRng('floor-' + i), { rooms: 8, floor: 1 })).toEqual(plain)
    expect(plain.rooms.every((room) => !('tough' in room))).toBe(true)
    expect(plain.rooms.every((room) => !room.id.startsWith('f2-'))).toBe(true)
  }
})

/** The floor 1 map for the seed golden-1, written down before floor 2 existed, byte for byte. */
const GOLDEN_FLOOR_1 =
  '{"rooms":[{"id":"start","kind":"fight","bugId":"nullPointerBeetle","next":["r1a","r1b"]},{"id":"r1a","kind":"rest","next":["r2a","r2b"]},{"id":"r1b","kind":"shop","next":["r2a"]},{"id":"r2a","kind":"mystery","bugId":"typoTermite","next":["r3a","r3b"]},{"id":"r2b","kind":"fight","bugId":"typoTermite","next":["r3a","r3b"]},{"id":"r3a","kind":"elite","bugId":"offByOneSpider","next":["boss"],"challengeIds":["spider-range"]},{"id":"r3b","kind":"fight","bugId":"syntaxSlug","next":["boss"]},{"id":"boss","kind":"boss","bugId":"logicBomb","next":[],"challengeIds":["bomb-1","bomb-2","bomb-3"]}],"startId":"start","bossId":"boss"}'

// Checks a floor 1 map is byte for byte what it was before floor 2, so old run logs still walk the same rooms.
test('floor 1 maps are byte for byte unchanged', () => {
  expect(JSON.stringify(generateFloor(createRng('golden-1').fork('floor'), { rooms: 8 }))).toBe(GOLDEN_FLOOR_1)
})

/** The floor 2 map for the seed golden-2, written down from v0.4.0 (commit 0c9b1a8) before floor 3 existed, byte for byte. */
const GOLDEN_FLOOR_2 =
  "{\"rooms\":[{\"id\":\"f2-start\",\"kind\":\"fight\",\"bugId\":\"typoTermite\",\"tough\":true,\"next\":[\"f2-r1a\",\"f2-r1b\"]},{\"id\":\"f2-r1a\",\"kind\":\"mystery\",\"bugId\":\"syntaxSlug\",\"tough\":true,\"next\":[\"f2-r2a\",\"f2-r2b\"]},{\"id\":\"f2-r1b\",\"kind\":\"shop\",\"next\":[\"f2-r2a\"]},{\"id\":\"f2-r2a\",\"kind\":\"elite\",\"bugId\":\"scopeCreep\",\"next\":[\"f2-r3a\"],\"challengeIds\":[\"creep-grow\"]},{\"id\":\"f2-r2b\",\"kind\":\"fight\",\"bugId\":\"nullPointerBeetle\",\"tough\":true,\"next\":[\"f2-r3b\"]},{\"id\":\"f2-r3a\",\"kind\":\"fight\",\"bugId\":\"typoTermite\",\"tough\":true,\"next\":[\"f2-boss\"]},{\"id\":\"f2-r3b\",\"kind\":\"rest\",\"next\":[\"f2-boss\"]},{\"id\":\"f2-boss\",\"kind\":\"boss\",\"bugId\":\"spaghettiHydra\",\"next\":[],\"challengeIds\":[\"hydra-1\",\"hydra-2\",\"hydra-3\"]}],\"startId\":\"f2-start\",\"bossId\":\"f2-boss\"}"

// Checks floor 1 and floor 2 maps are byte for byte what v0.4.0 built, so a run log saved on either floor still walks the same rooms.
test('floor1And2MapsUnchanged', () => {
  expect(JSON.stringify(generateFloor(createRng('golden-1').fork('floor'), { rooms: 8 }))).toBe(GOLDEN_FLOOR_1)
  expect(JSON.stringify(generateFloor(createRng('golden-2').fork('floor:2'), { rooms: 8, floor: 2 }))).toBe(GOLDEN_FLOOR_2)
})

/** The floor 3 normal fights: the two new card bugs and floor 2's Imp and Rats, all as they are (no tough room on floor 3); no floor 1 bug. */
const FLOOR_3_FIGHTS = ['stackOverflowOgre:plain', 'heisenbug:plain', 'indentationImp:plain', 'raceConditionRats:plain']

/** The floor 3 elites and the one challenge each brings. */
const FLOOR_3_ELITES: Record<string, string[]> = {
  recursionWraith: ['wraith-copies'],
  boilerplateGolem: ['golem-parts'],
  danglingFileGhost: ['ghost-lines'],
}

// Builds the floor 3 map for test seed i, forked the way a run forks it.
function floor3For(i: number): Floor {
  return generateFloor(createRng('run-' + i).fork('floor:3'), { rooms: 8, floor: 3 })
}

// Checks floor 3 is seeded, every id starts f3-, its fights, elites and boss come from the floor 3 plan, and every room still reaches the Memory Leak.
test('floor3UsesItsPlan', () => {
  expect(floor3For(7)).toEqual(floor3For(7))
  expect(new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(floor3For(i)))).size).toBeGreaterThan(1)
  const elitesSeen = new Set<string>()
  const fightsSeen = new Set<string>()
  for (let i = 0; i < SEEDS; i++) {
    const floor = floor3For(i)
    expect(floor.rooms).toHaveLength(8)
    expect(floor.startId).toBe('f3-start')
    expect(floor.bossId).toBe('f3-boss')
    for (const room of floor.rooms) {
      expect(room.id.startsWith('f3-')).toBe(true)
      for (const next of room.next) expect(next.startsWith('f3-')).toBe(true)
      expect(reachableFrom(floor, room.id).has(floor.bossId)).toBe(true)
      if (room.kind === 'fight' || room.kind === 'mystery') {
        const entry = `${room.bugId}:${room.tough ? 'tough' : 'plain'}`
        expect(FLOOR_3_FIGHTS).toContain(entry)
        fightsSeen.add(entry)
      } else {
        expect(room.tough).toBeUndefined()
      }
    }
    expect(countKind(floor, 'elite')).toBe(1)
    expect(countKind(floor, 'shop')).toBe(1)
    expect(countKind(floor, 'rest')).toBe(1)
    const elite = floor.rooms.find((room) => room.kind === 'elite') as Room
    expect(elite.challengeIds).toEqual(FLOOR_3_ELITES[elite.bugId as string])
    elitesSeen.add(elite.bugId as string)
    expect(floor.rooms[floor.rooms.length - 1]).toEqual({
      id: 'f3-boss',
      kind: 'boss',
      bugId: 'memoryLeak',
      next: [],
      challengeIds: ['leak-1', 'leak-2', 'leak-3'],
    })
  }
  expect([...elitesSeen].sort()).toEqual(Object.keys(FLOOR_3_ELITES).sort())
  expect([...fightsSeen].sort()).toEqual([...FLOOR_3_FIGHTS].sort())
})
