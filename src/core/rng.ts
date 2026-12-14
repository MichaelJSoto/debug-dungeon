/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Seeded random number generator that every game rule draws from, so runs and fights are replayable.
 * Decision: cyrb53 hashes the seed string and mulberry32 generates; both are tiny, fast and deterministic, and forks hash the parent seed plus a label so they never depend on parent draw order.
 */

/** A deterministic stream of random values built from a seed string. */
export interface Rng {
  /** A float in [0, 1). */
  next(): number
  /** An integer from min to max, inclusive on both ends. */
  int(min: number, max: number): number
  /** One item from a non-empty array. */
  pick<T>(items: readonly T[]): T
  /** A new array holding the items in shuffled order; the input is not changed. */
  shuffle<T>(items: readonly T[]): T[]
  /** An independent stream seeded from this stream's seed plus the label. */
  fork(label: string): Rng
}

// Hashes a string with cyrb53 and returns its low 32 bits as an unsigned integer.
function hashSeed(seed: string): number {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507)
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507)
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return h1 >>> 0
}

// Builds a mulberry32 generator from a 32-bit state; each call returns a float in [0, 1).
function mulberry32(state: number): () => number {
  let a = state >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Creates a seeded stream; the same seed always yields the same sequence of values.
export function createRng(seed: string): Rng {
  const draw = mulberry32(hashSeed(seed))

  const rng: Rng = {
    // Returns the next float in [0, 1).
    next: () => draw(),

    // Returns an integer from min to max, inclusive on both ends.
    int: (min, max) => min + Math.floor(draw() * (max - min + 1)),

    // Returns one item; an empty array is a programming mistake, so it throws.
    pick: (items) => {
      if (items.length === 0) throw new Error('rng.pick called with an empty array')
      return items[rng.int(0, items.length - 1)]
    },

    // Returns a shuffled copy using Fisher-Yates, leaving the input as it was.
    shuffle: (items) => {
      const out = [...items]
      for (let i = out.length - 1; i > 0; i--) {
        const j = rng.int(0, i)
        ;[out[i], out[j]] = [out[j], out[i]]
      }
      return out
    },

    // Returns a child stream keyed on this seed and the label only, never on draws made so far.
    fork: (label) => createRng(`${seed}/${label}`),
  }
  return rng
}
