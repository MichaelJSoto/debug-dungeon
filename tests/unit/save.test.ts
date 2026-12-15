/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Unit tests for the browser save: loading, validating and writing the player's progress and settings.
 * Decision: A small hand-written fake Storage stands in for localStorage, so each failure mode (missing, corrupt, wrong shape, throwing storage) is set up exactly and runs in Node.
 */
import { expect, test } from 'vitest'
import { DEFAULT_SAVE, loadSave, writeSave } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'

const KEY = 'debug-dungeon:save:v1'

// Builds an in-memory Storage, optionally seeded with one raw value under the save key.
function fakeStorage(raw?: string): Storage {
  const items = new Map<string, string>()
  if (raw !== undefined) items.set(KEY, raw)
  return {
    get length() { return items.size },
    clear() { items.clear() },
    getItem(key: string) { return items.has(key) ? items.get(key)! : null },
    key(index: number) { return [...items.keys()][index] ?? null },
    removeItem(key: string) { items.delete(key) },
    setItem(key: string, value: string) { items.set(key, String(value)) },
  }
}

// Builds a valid save with a few non-default values, for round trips and shape tests.
function sampleSave(): SaveData {
  return {
    version: 1,
    provedTiers: [1, 2, 3],
    bankedBounty: 42,
    settings: { difficulty: 'student', textScale: 1.25, reducedMotion: true, highContrast: false, theme: 'afterHours' },
  }
}

// Stores a sample save with one change applied, then loads it, to test a single bad field at a time.
function loadWith(change: (raw: Record<string, any>) => void) {
  const raw: Record<string, any> = JSON.parse(JSON.stringify(sampleSave()))
  change(raw)
  return loadSave(fakeStorage(JSON.stringify(raw)))
}

// Checks that a first visit (nothing stored) starts with defaults and is not reported as a failure.
test('missing save gives defaults and saveFailed false', () => {
  expect(loadSave(fakeStorage())).toEqual({ data: DEFAULT_SAVE, saveFailed: false })
})

// Checks that a value that is not JSON falls back to defaults and is reported.
test('corrupt JSON gives defaults and saveFailed true', () => {
  expect(loadSave(fakeStorage('{not json'))).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks that a save from a future version is not trusted.
test('version 2 save gives defaults and saveFailed true', () => {
  expect(loadWith((raw) => { raw.version = 2 })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks that a browser with storage disabled (no Storage object) still starts the game.
test('null storage gives defaults and saveFailed true', () => {
  expect(loadSave(null)).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks that a full or blocked storage makes writeSave report failure instead of throwing.
test('a storage whose setItem throws makes writeSave return false', () => {
  const storage = fakeStorage()
  storage.setItem = () => { throw new Error('QuotaExceededError') }
  expect(writeSave(storage, sampleSave())).toBe(false)
})

// Checks that what writeSave stores, loadSave reads back unchanged.
test('round trip keeps provedTiers and bankedBounty', () => {
  const storage = fakeStorage()
  expect(writeSave(storage, sampleSave())).toBe(true)
  const loaded = loadSave(storage)
  expect(loaded.saveFailed).toBe(false)
  expect(loaded.data.provedTiers).toEqual([1, 2, 3])
  expect(loaded.data.bankedBounty).toBe(42)
  expect(loaded.data).toEqual(sampleSave())
})

// Checks that writeSave with no storage reports failure.
test('writeSave with null storage returns false', () => {
  expect(writeSave(null, sampleSave())).toBe(false)
})

// Checks that a field with the wrong type (a string where a boolean belongs) is rejected.
test('a wrong field type gives defaults and saveFailed true', () => {
  expect(loadWith((raw) => { raw.settings.reducedMotion = 'yes' })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks that a text scale outside the three allowed sizes is rejected.
test('an out-of-range textScale gives defaults and saveFailed true', () => {
  expect(loadWith((raw) => { raw.settings.textScale = 2 })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks that a theme name the game does not have is rejected.
test('an unknown theme gives defaults and saveFailed true', () => {
  expect(loadWith((raw) => { raw.settings.theme = 'neon' })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks that an unknown difficulty is rejected.
test('an unknown difficulty gives defaults and saveFailed true', () => {
  expect(loadWith((raw) => { raw.settings.difficulty = 'expert' })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks that proved tiers must all be whole numbers.
test('a proved tier that is not a whole number gives defaults and saveFailed true', () => {
  expect(loadWith((raw) => { raw.provedTiers = [1, 2.5] })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
  expect(loadWith((raw) => { raw.provedTiers = '1,2' })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks that banked Bug Bounty must be a finite number of at least 0.
test('a negative or non-finite bankedBounty gives defaults and saveFailed true', () => {
  expect(loadWith((raw) => { raw.bankedBounty = -1 })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
  expect(loadSave(fakeStorage(JSON.stringify(sampleSave()).replace('42', '1e999')))).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks that a stored value that is valid JSON but not an object (null, a number) is rejected.
test('a non-object save gives defaults and saveFailed true', () => {
  expect(loadSave(fakeStorage('null'))).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
  expect(loadSave(fakeStorage('7'))).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks that fields the game does not know about are dropped, at the top level and in settings.
test('extra fields are dropped from a loaded save', () => {
  const loaded = loadWith((raw) => { raw.cheat = true; raw.settings.volume = 11 })
  expect(loaded.saveFailed).toBe(false)
  expect(loaded.data).toEqual(sampleSave())
  expect(Object.keys(loaded.data).sort()).toEqual(['bankedBounty', 'provedTiers', 'settings', 'version'])
  expect(Object.keys(loaded.data.settings).sort()).toEqual(['difficulty', 'highContrast', 'reducedMotion', 'textScale', 'theme'])
})

// Checks that a storage whose getItem throws (as some private modes do) gives defaults instead of an error.
test('a storage whose getItem throws gives defaults and saveFailed true', () => {
  const storage = fakeStorage()
  storage.getItem = () => { throw new Error('SecurityError') }
  expect(loadSave(storage)).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks that a storage object that throws on any property read never makes load or write throw.
test('a storage that throws on every access never throws from loadSave or writeSave', () => {
  const hostile = new Proxy({}, { get() { throw new Error('SecurityError') } }) as Storage
  expect(loadSave(hostile)).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
  expect(writeSave(hostile, sampleSave())).toBe(false)
})

// Checks that changing a loaded save cannot change the defaults handed out by the next load.
test('changing a loaded save does not change the next load defaults', () => {
  const first = loadSave(fakeStorage()).data
  first.provedTiers.push(9)
  first.bankedBounty = 500
  first.settings.theme = 'afterHours'
  const second = loadSave(fakeStorage()).data
  expect(second.provedTiers).toEqual([])
  expect(second.bankedBounty).toBe(0)
  expect(second.settings.theme).toBe('paper')
  expect(second).toEqual(DEFAULT_SAVE)
})

// Checks that the exported defaults are frozen all the way down, so no caller can change them.
test('DEFAULT_SAVE is deeply frozen', () => {
  expect(Object.isFrozen(DEFAULT_SAVE)).toBe(true)
  expect(Object.isFrozen(DEFAULT_SAVE.settings)).toBe(true)
  expect(Object.isFrozen(DEFAULT_SAVE.provedTiers)).toBe(true)
})
