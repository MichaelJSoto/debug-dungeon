/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 2.3
 * Intent: Unit tests for the browser save: loading, validating and writing the player's progress and settings, and moving a version 1 save to version 2.
 * Decision: A small hand-written fake Storage stands in for localStorage, so each failure mode (missing, corrupt, wrong shape, throwing storage) and each mix of version 1 and version 2 values is set up exactly and runs in Node. Version 2.3 (stage 6, Task 2): the save remembers which concept walkthroughs have shown (walkthroughsSeen). A missing field reads as none seen, a broken one keeps its good entries or reads as none and never fails the save, a save carrying the field still passes the field-by-field version 2 check an older build makes, and walkthroughTaught treats proved tiers 1 to 3 as taught by the first day.
 */
import { expect, test } from 'vitest'
import { DEFAULT_SAVE, loadSave, mergeLateV1, migrateV1, walkthroughTaught, writeSave } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'

const KEY = 'debug-dungeon:save:v2'
const V1_KEY = 'debug-dungeon:save:v1'

// Builds an in-memory Storage, optionally seeded with one raw value under the version 2 key and one under the version 1 key.
function fakeStorage(raw?: string, v1Raw?: string): Storage {
  const items = new Map<string, string>()
  if (raw !== undefined) items.set(KEY, raw)
  if (v1Raw !== undefined) items.set(V1_KEY, v1Raw)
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
    version: 2,
    provedTiers: [1, 2, 3],
    bankedBounty: 42,
    perks: ['extraRam', 'linter'],
    v1BankSeen: 30,
    walkthroughsSeen: [4],
    settings: {
      difficulty: 'student',
      textScale: 1.25,
      reducedMotion: true,
      highContrast: false,
      theme: 'afterHours',
      sound: false,
      volume: 'loud',
    },
  }
}

// Builds a version 1 save the way the last build stored it, with the given bank and proved tiers.
function v1Save(bankedBounty: number, provedTiers: number[]): Record<string, unknown> {
  return {
    version: 1,
    provedTiers,
    bankedBounty,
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
test('version 3 save gives defaults and saveFailed true', () => {
  expect(loadWith((raw) => { raw.version = 3 })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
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
  const loaded = loadWith((raw) => { raw.cheat = true; raw.settings.fontFamily = 'Comic' })
  expect(loaded.saveFailed).toBe(false)
  expect(loaded.data).toEqual(sampleSave())
  expect(Object.keys(loaded.data).sort()).toEqual(['bankedBounty', 'perks', 'provedTiers', 'settings', 'v1BankSeen', 'version', 'walkthroughsSeen'])
  expect(Object.keys(loaded.data.settings).sort()).toEqual([
    'difficulty',
    'highContrast',
    'reducedMotion',
    'sound',
    'textScale',
    'theme',
    'volume',
  ])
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
  expect(Object.isFrozen(DEFAULT_SAVE.perks)).toBe(true)
  expect(Object.isFrozen(DEFAULT_SAVE.walkthroughsSeen)).toBe(true)
})

// Checks the new version 2 defaults: no perks, no version 1 bank seen, sound on at Medium.
test('DEFAULT_SAVE is version 2 with no perks and sound on at medium', () => {
  expect(DEFAULT_SAVE).toMatchObject({ version: 2, perks: [], v1BankSeen: 0, settings: { sound: true, volume: 'medium' } })
})

// Checks a version 1 save moves to version 2 with every field kept and the new ones at their defaults.
test('migratesAV1Save', () => {
  const v1 = v1Save(140, [1, 2, 3])
  v1.settings = { difficulty: 'beginner', textScale: 1, reducedMotion: false, highContrast: false, theme: 'afterHours' }
  expect(migrateV1(v1)).toEqual({
    version: 2,
    provedTiers: [1, 2, 3],
    bankedBounty: 140,
    perks: [],
    v1BankSeen: 140,
    walkthroughsSeen: [],
    settings: {
      difficulty: 'beginner',
      textScale: 1,
      reducedMotion: false,
      highContrast: false,
      theme: 'afterHours',
      sound: true,
      volume: 'medium',
    },
  })
  const loaded = loadSave(fakeStorage(undefined, JSON.stringify(v1)))
  expect(loaded.saveFailed).toBe(false)
  expect(loaded.data).toEqual(migrateV1(v1))
})

// Checks loading with only a version 1 save writes version 2 and leaves the version 1 string exactly as it was.
test('writesV2AndLeavesV1', () => {
  const v1Text = JSON.stringify(v1Save(140, [1, 2, 3]))
  const storage = fakeStorage(undefined, v1Text)
  const loaded = loadSave(storage)
  expect(storage.getItem(V1_KEY)).toBe(v1Text)
  expect(storage.getItem(KEY)).not.toBeNull()
  expect(JSON.parse(storage.getItem(KEY)!)).toEqual(loaded.data)
  expect(loaded.data.version).toBe(2)
})

// Checks that when both versions are stored, the version 2 save is the one used.
test('prefersV2WhenBothExist', () => {
  const v2 = { ...sampleSave(), bankedBounty: 75, v1BankSeen: 140 }
  const loaded = loadSave(fakeStorage(JSON.stringify(v2), JSON.stringify(v1Save(140, [1]))))
  expect(loaded).toEqual({ data: v2, saveFailed: false })
})

// Checks a version 1 bank that grew after the move (an old tab banked) is added to version 2, with any new tiers.
test('picksUpALateV1Bank', () => {
  const v2: SaveData = { ...sampleSave(), bankedBounty: 40, v1BankSeen: 140, provedTiers: [1, 2, 3] }
  const merged = mergeLateV1(v2, v1Save(165, [1, 2, 3, 4]))
  expect(merged.bankedBounty).toBe(65)
  expect(merged.provedTiers).toEqual(expect.arrayContaining([1, 2, 3, 4]))
  expect(merged.provedTiers).toHaveLength(4)
  expect(merged.v1BankSeen).toBe(165)
  expect(merged.perks).toEqual(v2.perks)
  expect(merged.settings).toEqual(v2.settings)
  const storage = fakeStorage(JSON.stringify(v2), JSON.stringify(v1Save(165, [1, 2, 3, 4])))
  const loaded = loadSave(storage)
  expect(loaded).toEqual({ data: merged, saveFailed: false })
  expect(JSON.parse(storage.getItem(KEY)!)).toEqual(merged)
  expect(loadSave(storage).data.bankedBounty).toBe(65)
})

// Checks a version 1 value with nothing new, a lower bank, or a broken value changes nothing.
test('ignoresAnUnchangedV1', () => {
  const v2: SaveData = { ...sampleSave(), bankedBounty: 40, v1BankSeen: 140 }
  expect(mergeLateV1(v2, v1Save(140, [1, 2]))).toBe(v2)
  expect(mergeLateV1(v2, v1Save(100, [1]))).toBe(v2)
  expect(mergeLateV1(v2, null)).toBe(v2)
  expect(mergeLateV1(v2, 'not a save')).toBe(v2)
  expect(mergeLateV1(v2, { ...v1Save(500, [9]), version: 3 })).toBe(v2)
  const v2Text = JSON.stringify(v2)
  const storage = fakeStorage(v2Text, JSON.stringify(v1Save(140, [1, 2])))
  expect(loadSave(storage)).toEqual({ data: v2, saveFailed: false })
  expect(storage.getItem(KEY)).toBe(v2Text)
})

// Checks a version 1 save with odd values keeps what is valid, fills defaults for the rest and never throws.
test('oddV1ValuesKeepWhatIsValid', () => {
  const odd = { version: 1, provedTiers: [1, 2, 3], bankedBounty: -5 }
  expect(migrateV1(odd)).toEqual({ ...structuredClone(DEFAULT_SAVE), provedTiers: [1, 2, 3], bankedBounty: 0, v1BankSeen: 0 })
  const oddTheme = { ...v1Save(140, []), provedTiers: [1, 2.5, 3, -1, 'x'], settings: { difficulty: 'student', textScale: 3, reducedMotion: true, highContrast: 'no', theme: 'neon' } }
  const migrated = migrateV1(oddTheme)!
  expect(migrated.provedTiers).toEqual([1, 3])
  expect(migrated.bankedBounty).toBe(140)
  expect(migrated.settings).toEqual({ ...DEFAULT_SAVE.settings, difficulty: 'student', reducedMotion: true })
  expect(migrateV1({ version: 1, provedTiers: 'all', bankedBounty: Infinity, settings: [] })).toEqual({ ...structuredClone(DEFAULT_SAVE) })
  expect(() => migrateV1(null)).not.toThrow()
  expect(migrateV1(null)).toBeNull()
  expect(migrateV1([1])).toBeNull()
  expect(migrateV1({ ...v1Save(10, [1]), version: 2 })).toBeNull()
  const loaded = loadSave(fakeStorage(undefined, JSON.stringify(odd)))
  expect(loaded).toEqual({ data: migrateV1(odd), saveFailed: false })
})

// Checks a corrupt version 2 value still falls back to the defaults with the save failed note, as before.
test('corruptV2FallsBackWithNote', () => {
  expect(loadSave(fakeStorage('{not json'))).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
  expect(loadWith((raw) => { raw.v1BankSeen = -1 })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
  expect(loadWith((raw) => { raw.settings.volume = 'deafening' })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
  expect(loadWith((raw) => { raw.settings.sound = 'on' })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
  expect(loadSave(fakeStorage(undefined, '{not json'))).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
})

// Checks a version 2 save naming a perk this build does not have (one a later stage added, after a rollback) keeps everything else: the unknown id is skipped, the bank and proved tiers stay, and no save failed note shows.
test('skipsUnknownPerkIds', () => {
  expect(loadWith((raw) => { raw.perks = ['extraRam', 'godMode'] })).toEqual({ data: { ...sampleSave(), perks: ['extraRam'] }, saveFailed: false })
  expect(loadWith((raw) => { raw.perks = ['godMode', 7, null] })).toEqual({ data: { ...sampleSave(), perks: [] }, saveFailed: false })
})

// Checks a version 2 save whose perks are not a list, or name one perk twice, is not trusted.
test('rejectsBadPerkLists', () => {
  expect(loadWith((raw) => { raw.perks = 'extraRam' })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
  expect(loadWith((raw) => { raw.perks = ['linter', 'linter'] })).toEqual({ data: DEFAULT_SAVE, saveFailed: true })
  expect(loadWith((raw) => { raw.perks = ['extraRam', 'warmCache', 'cleanBuild', 'linter'] }).saveFailed).toBe(false)
})

// Checks the walkthroughs a save has shown survive a write and a load unchanged.
test('save keeps walkthroughsSeen', () => {
  const storage = fakeStorage()
  const save = { ...sampleSave(), walkthroughsSeen: [1, 4, 7] }
  expect(writeSave(storage, save)).toBe(true)
  expect(loadSave(storage)).toEqual({ data: save, saveFailed: false })
  expect(DEFAULT_SAVE.walkthroughsSeen).toEqual([])
})

// Checks a save written before walkthroughs existed (no walkthroughsSeen) loads with none seen and no save failed note.
test('a missing walkthroughsSeen reads as []', () => {
  expect(loadWith((raw) => { delete raw.walkthroughsSeen })).toEqual({ data: { ...sampleSave(), walkthroughsSeen: [] }, saveFailed: false })
  expect(loadSave(fakeStorage(undefined, JSON.stringify(v1Save(140, [1])))).data.walkthroughsSeen).toEqual([])
})

// Checks an odd walkthroughsSeen never costs the bank, perks or proved tiers: a value that is not a list reads as none seen, and a list keeps only its tiers 1 to 7, once each and sorted.
test('a broken walkthroughsSeen (string, nested, out-of-range numbers) reads as [] or drops the bad entries and keeps bank, perks and proved tiers', () => {
  const kept = (seen: number[]) => ({ data: { ...sampleSave(), walkthroughsSeen: seen }, saveFailed: false })
  expect(loadWith((raw) => { raw.walkthroughsSeen = '1,2' })).toEqual(kept([]))
  expect(loadWith((raw) => { raw.walkthroughsSeen = null })).toEqual(kept([]))
  expect(loadWith((raw) => { raw.walkthroughsSeen = { 1: true } })).toEqual(kept([]))
  expect(loadWith((raw) => { raw.walkthroughsSeen = [[1], [2, 3]] })).toEqual(kept([]))
  expect(loadWith((raw) => { raw.walkthroughsSeen = [0, 8, -1, 2.5, 99, '3', null] })).toEqual(kept([]))
  expect(loadWith((raw) => { raw.walkthroughsSeen = [7, [4], 0, 2, 2, 'x', 5, 8] })).toEqual(kept([2, 5, 7]))
  const loaded = loadWith((raw) => { raw.walkthroughsSeen = 'broken' })
  expect(loaded.data.bankedBounty).toBe(42)
  expect(loaded.data.perks).toEqual(['extraRam', 'linter'])
  expect(loaded.data.provedTiers).toEqual([1, 2, 3])
})

// Checks a rollback during a deploy: v0.5.0 reads the same key and checks every field it knows one by one, and to it walkthroughsSeen is one more field it does not know. A save this build writes still has version 2 under the same key, every known field passes, and an unknown field is ignored without failing the save, so the bank, perks and proved tiers survive; this build keeps the field.
test("a v0.5.0 reader's rebuild ignores the field", () => {
  const storage = fakeStorage()
  writeSave(storage, { ...sampleSave(), walkthroughsSeen: [4, 7] })
  const stored = JSON.parse(storage.getItem(KEY)!)
  expect(stored.version).toBe(2)
  expect(stored.walkthroughsSeen).toEqual([4, 7])
  const { walkthroughsSeen, ...knownToV050 } = stored
  const asV050SeesIt = { ...knownToV050, aFieldThisBuildDoesNotKnow: walkthroughsSeen }
  const rebuilt = loadSave(fakeStorage(JSON.stringify(asV050SeesIt)))
  expect(rebuilt.saveFailed).toBe(false)
  expect(rebuilt.data.bankedBounty).toBe(42)
  expect(rebuilt.data.perks).toEqual(['extraRam', 'linter'])
  expect(rebuilt.data.provedTiers).toEqual([1, 2, 3])
  expect(rebuilt.data).not.toHaveProperty('aFieldThisBuildDoesNotKnow')
  expect(loadSave(storage).data.walkthroughsSeen).toEqual([4, 7])
})

// Checks which walkthroughs count as taught: one the save has shown, or tiers 1 to 3 once proved (the first day teaches them), but never a proved tier 4 or above until its walkthrough has shown.
test('walkthroughTaught is true for proved tiers 1 to 3 and false for proved tier 4 until seen', () => {
  const save: SaveData = { ...sampleSave(), provedTiers: [1, 2, 3, 4], walkthroughsSeen: [] }
  expect([1, 2, 3].map((tier) => walkthroughTaught(save, tier))).toEqual([true, true, true])
  expect(walkthroughTaught(save, 4)).toBe(false)
  expect(walkthroughTaught(save, 5)).toBe(false)
  expect(walkthroughTaught({ ...save, walkthroughsSeen: [4] }, 4)).toBe(true)
  const fresh: SaveData = { ...sampleSave(), provedTiers: [], walkthroughsSeen: [] }
  expect(walkthroughTaught(fresh, 1)).toBe(false)
  expect(walkthroughTaught({ ...fresh, walkthroughsSeen: [1, 7] }, 1)).toBe(true)
  expect(walkthroughTaught({ ...fresh, walkthroughsSeen: [1, 7] }, 7)).toBe(true)
})
