/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Stand-in browser storage for screen tests: one that keeps values in memory, and one that refuses every write.
 * Decision: Both follow the Storage interface exactly, so the app code under test cannot tell them from localStorage.
 */

// Makes a Storage that keeps its values in a Map; pass refuseWrites to make every setItem throw like a full or blocked storage.
export function memoryStorage(opts: { refuseWrites?: boolean; initial?: Record<string, string> } = {}): Storage {
  const values = new Map<string, string>(Object.entries(opts.initial ?? {}))
  return {
    get length() {
      return values.size
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key)
    },
    setItem: (key, value) => {
      if (opts.refuseWrites) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
      values.set(key, String(value))
    },
  }
}

// Builds a stored save with the given proved tiers and settings, the way a returning player's browser holds it.
export function storedSave(provedTiers: number[], settings: Record<string, unknown> = {}): Record<string, string> {
  const save = {
    version: 2,
    provedTiers,
    bankedBounty: 0,
    perks: [],
    v1BankSeen: 0,
    settings: {
      difficulty: 'beginner',
      textScale: 1,
      reducedMotion: false,
      highContrast: false,
      theme: 'paper',
      sound: true,
      volume: 'medium',
      ...settings,
    },
  }
  return { 'debug-dungeon:save:v2': JSON.stringify(save) }
}
