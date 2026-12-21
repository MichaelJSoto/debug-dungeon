/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 2.3
 * Intent: The browser save, version 2: proved tiers, banked Bug Bounty, owned perks and settings, read from and written to a Storage such as localStorage, with a move from the version 1 save.
 * Decision: Stored data is untrusted, so a version 2 value is checked field by field and rebuilt from known fields only, and anything wrong in it gives the defaults with the save failed note, except a perk id this build does not know, which is skipped: a rollback after a later stage adds a perk must not wipe the bank and proved tiers over one name. A version 1 value is never written or removed, so an older tab open during a deploy loses nothing; it is moved over leniently instead, keeping every valid field and filling defaults for the rest, because throwing away a returning player's bank over one odd setting would be worse than a default. Version 2 remembers the version 1 bank it has already taken in (v1BankSeen), so a bank an old tab adds later is picked up once and never counted twice. Every storage error is caught so a broken save never stops the game. Version 2.2 (stage 6, Task 2): the save remembers which concept walkthroughs have shown (walkthroughsSeen, tiers 1 to 7). The save stays version 2 under the same key, because the field only adds to it: an older build that reads it skips the field like any field it does not know, keeping the bank, perks and proved tiers, and at worst a walkthrough shows once more. The field is read leniently, unlike the rest: an entry that is not a tier from 1 to 7 is dropped, and a value that is not a list reads as none seen, because forgetting a walkthrough costs a player one more look while failing the save would cost them their bank. walkthroughTaught counts proved tiers 1 to 3 as taught, since the first day's senior dev notes teach them. Version 2.3 (stage 6, Task 5): TOP_TIER, the highest concept tier, is exported, so the game flow checks a tier against this one bound rather than a copy of its own.
 */
import type { PerkId } from './perks.ts'
import { PERK_IDS } from './perks.ts'
import type { Difficulty } from './run.ts'

/** How loud the game's sound plays. */
export type Volume = 'quiet' | 'medium' | 'loud'

/** Everything the game keeps between visits. */
export interface SaveData {
  version: 2
  provedTiers: number[]
  bankedBounty: number
  perks: PerkId[]
  /** The version 1 bank already counted into this save, so a later version 1 bank adds only the difference. */
  v1BankSeen: number
  /** The concept tiers (1 to 7) whose walkthroughs have shown, sorted, each once. */
  walkthroughsSeen: number[]
  settings: {
    difficulty: Difficulty
    textScale: 1 | 1.25 | 1.5
    reducedMotion: boolean
    highContrast: boolean
    theme: 'paper' | 'afterHours'
    sound: boolean
    volume: Volume
  }
}

/** The storage key; the version in it matches SaveData.version. */
const SAVE_KEY = 'debug-dungeon:save:v2'

/** The version 1 key: read to move an older save over, never written or removed. */
const V1_SAVE_KEY = 'debug-dungeon:save:v1'

const DIFFICULTIES: readonly Difficulty[] = ['beginner', 'student']
const TEXT_SCALES: readonly number[] = [1, 1.25, 1.5]
const THEMES: readonly string[] = ['paper', 'afterHours']
const VOLUMES: readonly Volume[] = ['quiet', 'medium', 'loud']

/** The highest concept tier, the last with a walkthrough: tier 7, Deeper. The game flow keeps The Repo's tiers and the walkthroughs seen inside the same bound. */
export const TOP_TIER = 7

/** The tiers the first day's senior dev notes teach, so a save that proved them counts their walkthroughs as taught. */
const FIRST_DAY_TIERS: readonly number[] = [1, 2, 3]

/** The save a new player starts with. Frozen all the way down; loadSave hands out copies. */
export const DEFAULT_SAVE: SaveData = Object.freeze({
  version: 2,
  provedTiers: Object.freeze([]) as unknown as number[],
  bankedBounty: 0,
  perks: Object.freeze([]) as unknown as PerkId[],
  v1BankSeen: 0,
  walkthroughsSeen: Object.freeze([]) as unknown as number[],
  settings: Object.freeze({
    difficulty: 'beginner',
    textScale: 1,
    reducedMotion: false,
    highContrast: false,
    theme: 'paper',
    sound: true,
    volume: 'medium',
  }),
})

// Makes a fresh, unfrozen copy of a save that shares nothing with its source.
function copySave(save: SaveData): SaveData {
  return {
    version: 2,
    provedTiers: [...save.provedTiers],
    bankedBounty: save.bankedBounty,
    perks: [...save.perks],
    v1BankSeen: save.v1BankSeen,
    walkthroughsSeen: [...save.walkthroughsSeen],
    settings: { ...save.settings },
  }
}

// Tells whether a value is a plain object (not null, not an array).
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Tells whether a value is a proved tier: a whole number of at least 0.
function isTier(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0
}

// Tells whether a value is an amount of Bug Bounty: a finite number of at least 0.
function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

// Tells whether a value is one of the allowed choices.
function isOneOf<T>(value: unknown, choices: readonly T[]): value is T {
  return choices.includes(value as T)
}

// Keeps the known perk ids of an untrusted list, skipping any this build does not have; null when it is not a list or names a perk twice.
function cleanPerks(value: unknown): PerkId[] | null {
  if (!Array.isArray(value)) return null
  const known = value.filter((p): p is PerkId => isOneOf(p, PERK_IDS))
  return new Set(known).size === known.length ? known : null
}

// Tells whether a value is a concept tier with a walkthrough: a whole number from 1 to 7.
function isWalkthroughTier(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= TOP_TIER
}

// Keeps the walkthrough tiers of an untrusted value, sorted and each once; anything that is not a list reads as none seen, and any entry that is not a tier from 1 to 7 is dropped.
function cleanWalkthroughs(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(isWalkthroughTier))].sort((a, b) => a - b)
}

// Checks an untrusted parsed value and returns a clean version 2 save with only the known fields, or null if any field is wrong; walkthroughsSeen is the one field that is cleaned rather than checked.
function parseSave(value: unknown): SaveData | null {
  if (!isRecord(value) || value.version !== 2) return null
  const { provedTiers, bankedBounty, perks, v1BankSeen, settings } = value
  if (!Array.isArray(provedTiers) || !provedTiers.every(isTier)) return null
  const owned = cleanPerks(perks)
  if (!isAmount(bankedBounty) || !isAmount(v1BankSeen) || owned === null) return null
  if (!isRecord(settings)) return null
  const { difficulty, textScale, reducedMotion, highContrast, theme, sound, volume } = settings
  if (!isOneOf(difficulty, DIFFICULTIES) || !isOneOf(textScale, TEXT_SCALES) || !isOneOf(theme, THEMES)) return null
  if (typeof reducedMotion !== 'boolean' || typeof highContrast !== 'boolean' || typeof sound !== 'boolean') return null
  if (!isOneOf(volume, VOLUMES)) return null
  return {
    version: 2,
    provedTiers: [...provedTiers],
    bankedBounty,
    perks: owned,
    v1BankSeen,
    walkthroughsSeen: cleanWalkthroughs(value.walkthroughsSeen),
    settings: {
      difficulty,
      textScale: textScale as SaveData['settings']['textScale'],
      reducedMotion,
      highContrast,
      theme: theme as SaveData['settings']['theme'],
      sound,
      volume,
    },
  }
}

/**
 * Moves an untrusted version 1 value to a version 2 save. Returns null only when the value is not a
 * version 1 save object at all. Otherwise every valid field is kept and every odd one takes its
 * default: tiers that are not whole numbers are left out, a bank below 0 or not finite becomes 0,
 * and each setting falls back on its own. perks and walkthroughs seen start empty, sound on at Medium, and v1BankSeen
 * records the bank taken in. Never throws.
 */
export function migrateV1(raw: unknown): SaveData | null {
  if (!isRecord(raw) || raw.version !== 1) return null
  const save = copySave(DEFAULT_SAVE)
  if (Array.isArray(raw.provedTiers)) save.provedTiers = [...new Set(raw.provedTiers.filter(isTier))]
  if (isAmount(raw.bankedBounty)) save.bankedBounty = raw.bankedBounty
  save.v1BankSeen = save.bankedBounty
  const settings = isRecord(raw.settings) ? raw.settings : {}
  if (isOneOf(settings.difficulty, DIFFICULTIES)) save.settings.difficulty = settings.difficulty
  if (isOneOf(settings.textScale, TEXT_SCALES)) save.settings.textScale = settings.textScale as SaveData['settings']['textScale']
  if (typeof settings.reducedMotion === 'boolean') save.settings.reducedMotion = settings.reducedMotion
  if (typeof settings.highContrast === 'boolean') save.settings.highContrast = settings.highContrast
  if (isOneOf(settings.theme, THEMES)) save.settings.theme = settings.theme as SaveData['settings']['theme']
  return save
}

/**
 * Picks up what a version 1 save gained after the move (an older tab banked after the deploy): adds
 * the part of its bank above v1BankSeen, joins in any proved tier version 2 lacks, and moves
 * v1BankSeen up to the version 1 bank. Returns the same save object when there is nothing new,
 * including when the version 1 value is missing or not a version 1 save. Never throws.
 */
export function mergeLateV1(save: SaveData, v1Raw: unknown): SaveData {
  const v1 = migrateV1(v1Raw)
  if (v1 === null) return save
  const gained = Math.max(0, v1.bankedBounty - save.v1BankSeen)
  const newTiers = v1.provedTiers.filter((tier) => !save.provedTiers.includes(tier))
  if (gained === 0 && newTiers.length === 0) return save
  return {
    ...copySave(save),
    provedTiers: [...save.provedTiers, ...newTiers],
    bankedBounty: save.bankedBounty + gained,
    v1BankSeen: Math.max(save.v1BankSeen, v1.bankedBounty),
  }
}

/** Tells whether a tier's walkthrough counts as taught: the save has shown it, or it is tier 1, 2 or 3 and the save has proved it, since the first day teaches those. */
export function walkthroughTaught(save: SaveData, tier: number): boolean {
  if (save.walkthroughsSeen.includes(tier)) return true
  return FIRST_DAY_TIERS.includes(tier) && save.provedTiers.includes(tier)
}

// Reads and parses the version 1 value, or gives undefined when it is missing, unreadable or not JSON.
function readV1(storage: Storage): unknown {
  try {
    const raw = storage.getItem(V1_SAVE_KEY)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}

/**
 * Reads the save from storage. Never throws. A version 2 value is used when there is one, with any
 * late version 1 bank merged in and written back. With no version 2 value, a version 1 value is moved
 * over and written as version 2 (the version 1 value stays as it is). No storage, a storage error, or
 * a stored value that is corrupt, from another version or the wrong shape gives the defaults with
 * saveFailed true. Nothing stored yet (a first visit) gives the defaults with saveFailed false.
 */
export function loadSave(storage: Storage | null): { data: SaveData; saveFailed: boolean } {
  if (storage === null) return { data: copySave(DEFAULT_SAVE), saveFailed: true }
  try {
    const raw = storage.getItem(SAVE_KEY)
    if (raw === null) {
      const v1Text = storage.getItem(V1_SAVE_KEY)
      if (v1Text === null) return { data: copySave(DEFAULT_SAVE), saveFailed: false }
      const migrated = migrateV1(JSON.parse(v1Text))
      if (migrated !== null) {
        writeSave(storage, migrated)
        return { data: migrated, saveFailed: false }
      }
    } else {
      const data = parseSave(JSON.parse(raw))
      if (data !== null) {
        const merged = mergeLateV1(data, readV1(storage))
        if (merged !== data) writeSave(storage, merged)
        return { data: merged, saveFailed: false }
      }
    }
  } catch {
    // Fall through to the defaults: a storage error or corrupt JSON is a failed load, not a crash.
  }
  return { data: copySave(DEFAULT_SAVE), saveFailed: true }
}

/** Writes the save to storage. Returns true if it was stored, false if storage is missing or refused it. Never throws. */
export function writeSave(storage: Storage | null, data: SaveData): boolean {
  if (storage === null) return false
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
