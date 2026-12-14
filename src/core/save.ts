/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: The browser save: proved tiers, banked Bug Bounty and settings, read from and written to a Storage such as localStorage.
 * Decision: Stored data is untrusted, so loadSave checks every field and rebuilds a fresh object from known fields only, and both functions catch every storage error so a broken save never stops the game.
 */
import type { Difficulty } from './run.ts'

/** Everything the game keeps between visits. */
export interface SaveData {
  version: 1
  provedTiers: number[]
  bankedBounty: number
  settings: {
    difficulty: Difficulty
    textScale: 1 | 1.25 | 1.5
    reducedMotion: boolean
    highContrast: boolean
    theme: 'paper' | 'afterHours'
  }
}

/** The storage key; the version in it matches SaveData.version. */
const SAVE_KEY = 'debug-dungeon:save:v1'

const DIFFICULTIES: readonly Difficulty[] = ['beginner', 'student']
const TEXT_SCALES: readonly number[] = [1, 1.25, 1.5]
const THEMES: readonly string[] = ['paper', 'afterHours']

/** The save a new player starts with. Frozen all the way down; loadSave hands out copies. */
export const DEFAULT_SAVE: SaveData = Object.freeze({
  version: 1,
  provedTiers: Object.freeze([]) as unknown as number[],
  bankedBounty: 0,
  settings: Object.freeze({
    difficulty: 'beginner',
    textScale: 1,
    reducedMotion: false,
    highContrast: false,
    theme: 'paper',
  }),
})

// Makes a fresh, unfrozen copy of a save that shares nothing with its source.
function copySave(save: SaveData): SaveData {
  return { version: 1, provedTiers: [...save.provedTiers], bankedBounty: save.bankedBounty, settings: { ...save.settings } }
}

// Tells whether a value is a plain object (not null, not an array).
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Checks an untrusted parsed value and returns a clean save with only the known fields, or null if any field is wrong.
function parseSave(value: unknown): SaveData | null {
  if (!isRecord(value) || value.version !== 1) return null
  const { provedTiers, bankedBounty, settings } = value
  if (!Array.isArray(provedTiers) || !provedTiers.every((t) => Number.isSafeInteger(t) && t >= 0)) return null
  if (typeof bankedBounty !== 'number' || !Number.isFinite(bankedBounty) || bankedBounty < 0) return null
  if (!isRecord(settings)) return null
  const { difficulty, textScale, reducedMotion, highContrast, theme } = settings
  if (typeof difficulty !== 'string' || !DIFFICULTIES.includes(difficulty as Difficulty)) return null
  if (typeof textScale !== 'number' || !TEXT_SCALES.includes(textScale)) return null
  if (typeof reducedMotion !== 'boolean' || typeof highContrast !== 'boolean') return null
  if (typeof theme !== 'string' || !THEMES.includes(theme)) return null
  return {
    version: 1,
    provedTiers: [...provedTiers] as number[],
    bankedBounty,
    settings: {
      difficulty: difficulty as Difficulty,
      textScale: textScale as SaveData['settings']['textScale'],
      reducedMotion,
      highContrast,
      theme: theme as SaveData['settings']['theme'],
    },
  }
}

/**
 * Reads the save from storage. Never throws: no storage, a storage error, or a stored value that is
 * corrupt, from another version or the wrong shape gives the defaults with saveFailed true. Nothing
 * stored yet (a first visit) gives the defaults with saveFailed false.
 */
export function loadSave(storage: Storage | null): { data: SaveData; saveFailed: boolean } {
  if (storage === null) return { data: copySave(DEFAULT_SAVE), saveFailed: true }
  try {
    const raw = storage.getItem(SAVE_KEY)
    if (raw === null) return { data: copySave(DEFAULT_SAVE), saveFailed: false }
    const data = parseSave(JSON.parse(raw))
    if (data !== null) return { data, saveFailed: false }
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
