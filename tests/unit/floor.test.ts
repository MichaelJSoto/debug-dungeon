/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Unit tests for floor generation and the fixed tutorial floor.
 * Decision: Shape rules are checked across 500 seeds, so a layout bug that only shows on some seeds still fails the suite.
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
