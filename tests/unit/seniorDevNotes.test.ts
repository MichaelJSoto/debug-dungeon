/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.5
 * Intent: Checks the senior dev's notes: every tutorial room has one, the between-floors note is there and stays true after a passed boss, each is short, and none uses words that blame the player.
 * Decision: The room list comes from the real tutorial floor, so a room added later without a note fails here instead of showing an empty screen. Version 1.4 (stage 5, Task 7): the walk down to floor 3 has its own note, between-floor-3, checked like floor 2's: two or three lines on what floor 3 teaches and who waits at the end, and nothing that says floor 2 was cleared, since a passed Hydra shows it too. Version 1.5 (stage 7): the first day's rest note is headed Rest before the boss.
 */
import { describe, expect, test } from 'vitest'
import { SENIOR_DEV_NOTES, mothNoteKey } from '../../src/content/seniorDevNotes.ts'
import { TYPED_BUGS } from '../../src/core/bugs.ts'
import { tutorialFloor } from '../../src/core/floor.ts'

describe('senior dev notes', () => {
  // Checks each tutorial room, the moth's second note, the first map and the tutorial's end each have 1 to 3 lines.
  test('every tutorial room has a note with 1 to 3 lines', () => {
    const keys = [...tutorialFloor().rooms.map((r) => r.id), 'tut-moth-intent', 'map-first', 'run-end-first']
    for (const key of keys) {
      const note = SENIOR_DEV_NOTES[key]
      expect(note, key).toBeDefined()
      expect(note.lesson.length, key).toBeGreaterThan(0)
      expect(note.lines.length, key).toBeGreaterThanOrEqual(1)
      expect(note.lines.length, key).toBeLessThanOrEqual(3)
    }
  })

  // Checks no note has a long dash or the words Wrong or Invalid, so the voice stays on the player's side.
  test('no note has an em dash or the words Wrong or Invalid', () => {
    for (const [key, note] of Object.entries(SENIOR_DEV_NOTES)) {
      const text = [note.lesson, ...note.lines].join(' ')
      expect(text, key).not.toMatch(/[\u2013\u2014]/)
      expect(text, key).not.toMatch(/\b(wrong|invalid)\b/i)
    }
  })

  // Checks each lesson from the plan is taught in its own room.
  test('each room teaches its lesson', () => {
    const text = (key: string) => SENIOR_DEV_NOTES[key].lines.join(' ')
    expect(text('tut-moth-intent')).toMatch(/break/)
    expect(text('tut-t1')).toMatch(/int\(\)/)
    expect(text('tut-beetle')).toMatch(/if x is not None/)
    expect(text('tut-t2')).toMatch(/elif/)
    expect(text('tut-t3')).toMatch(/range/)
    expect(text('tut-rest')).toMatch(/30%/)
    expect(text('boss')).toMatch(/three wires/)
  })

  // Checks the first day's rest note is headed by the choice to make, not by a number the screen already works out.
  test("the first day's rest note is headed Rest before the boss", () => {
    expect(SENIOR_DEV_NOTES['tut-rest'].lesson).toBe('Rest before the boss')
  })

  // Checks the boss's words are honest about retries: each miss costs HP, so they do run out.
  test('the boss note says a miss costs HP and nothing promises endless retries', () => {
    const note = SENIOR_DEV_NOTES.boss.lines.join(' ')
    expect(note).toMatch(/miss costs HP/)
    expect(`${note} ${TYPED_BUGS.logicBomb.intro}`).not.toMatch(/never run out|as often as you like/)
  })

  // Checks the between-floors note has the two or three lines the spec asks for and says what floor 2 teaches: lists, functions and errors.
  test('the between-floors note is two or three lines about floor 2', () => {
    const note = SENIOR_DEV_NOTES['between-floors']
    expect(note).toBeDefined()
    expect(note.lesson.length).toBeGreaterThan(0)
    expect(note.lines.length).toBeGreaterThanOrEqual(2)
    expect(note.lines.length).toBeLessThanOrEqual(3)
    const text = note.lines.join(' ')
    expect(text).toMatch(/floor 2/i)
    expect(text).toMatch(/lists/)
    expect(text).toMatch(/functions/)
    expect(text).toMatch(/errors/)
  })

  // Checks the between-floors note never says floor 1 was cleared, since it also shows after Pass on this room at the Logic Bomb, where the lede says the floor isn't counted.
  test('the between-floors note is true after a passed boss', () => {
    expect(SENIOR_DEV_NOTES['between-floors'].lines.join(' ')).not.toMatch(/\b(clean|cleared|beat)\b/i)
  })

  // Checks the floor 3 between-floors note has two or three lines and says what floor 3 teaches (recursion, comprehensions and with) and who waits at the end.
  test('the floor 3 between-floors note is two or three lines about floor 3', () => {
    const note = SENIOR_DEV_NOTES['between-floor-3']
    expect(note).toBeDefined()
    expect(note.lesson).toMatch(/floor 3/i)
    expect(note.lines.length).toBeGreaterThanOrEqual(2)
    expect(note.lines.length).toBeLessThanOrEqual(3)
    const text = note.lines.join(' ')
    expect(text).toMatch(/floor 3/i)
    expect(text).toMatch(/recursion/)
    expect(text).toMatch(/comprehensions/)
    expect(text).toMatch(/with/)
    expect(text).toMatch(/Memory Leak/)
    for (const line of note.lines) expect(line.length, line).toBeLessThanOrEqual(120)
  })

  // Checks the floor 3 note never says floor 2 was cleared, since it also shows after Pass on the Hydra's room, where the floor isn't counted.
  test('the floor 3 between-floors note is true after a passed boss', () => {
    expect(SENIOR_DEV_NOTES['between-floor-3'].lines.join(' ')).not.toMatch(/\b(clean|cleared|beat)\b/i)
  })

  // Checks the moth shows the play-a-card note first and the intent note once a card is played.
  test('the moth note changes once a card is played', () => {
    expect(mothNoteKey(false)).toBe('tut-moth')
    expect(mothNoteKey(true)).toBe('tut-moth-intent')
  })
})
