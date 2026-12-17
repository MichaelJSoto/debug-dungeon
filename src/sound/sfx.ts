/*
 * Programmer: Michael Soto
 * Date: 2026-12-17
 * Version: 1.1
 * Intent: Every sound effect in the game, made in code with the Web Audio API: the recipe for each effect, the gain for each volume, and the player that turns a recipe into oscillators or filtered noise with a short envelope.
 * Decision: No files and no library, so nothing new loads from anywhere and the Content Security Policy stays as it is. This module is imported only on the player's first press, so the recipes and the player stay out of the first screen's download. Each note's envelope is a few straight ramps that start and end at zero gain, with at least 5 ms of attack so nothing clicks; the same points are what the tests read. Notes inside one effect never overlap, so an effect is never louder than its volume. The player never throws: a browser with no audio, a context that can't be made and a resume that rejects all leave the game silent, because sound is never the only signal. Noise comes from a small fixed generator, so it needs no randomness from the browser.
 */
import type { Volume } from '../core/save.ts'

/** Every effect the game plays. */
export type Sfx = 'cardPlayed' | 'tick' | 'bugHit' | 'playerHit' | 'heal' | 'block' | 'testPass' | 'testFail' | 'fightWon' | 'runLost' | 'spend'

/** One note of an effect: its pitch in Hz (gliding to `to` if given), when it starts and how long it lasts, in seconds. */
export interface Note {
  freq: number
  to?: number
  at: number
  dur: number
}

/** How to make one effect: the source, its notes, the attack, and how loud it peaks as a share of the volume. */
export interface Recipe {
  source: OscillatorType | 'noise'
  notes: Note[]
  /** Seconds from silence to the peak; at least 5 ms so the start never clicks. */
  attack: number
  /** The peak as a share of the volume's gain, at most 1. */
  level: number
}

/** The player the game drives: made on the first press, then played, suspended and resumed. */
export interface SoundPlayer {
  unlock(): void
  play(sfx: Sfx, volume: Volume): void
  suspend(): void
  resume(): void
}

/** The gain each volume peaks at. */
export const VOLUME_GAIN: Record<Volume, number> = { quiet: 0.15, medium: 0.35, loud: 0.6 }

/** Every effect, each under half a second, in the sketchbook spirit: simple and soft. */
export const RECIPES: Record<Sfx, Recipe> = {
  // A pencil tick: a few milliseconds of bright noise.
  cardPlayed: { source: 'noise', notes: [{ freq: 3200, at: 0, dur: 0.045 }], attack: 0.005, level: 0.55 },
  // A soft tick as the first line of the program runs.
  tick: { source: 'triangle', notes: [{ freq: 880, at: 0, dur: 0.07 }], attack: 0.005, level: 0.4 },
  // A thump as the bug is hit.
  bugHit: { source: 'sine', notes: [{ freq: 190, to: 90, at: 0, dur: 0.17 }], attack: 0.006, level: 0.95 },
  // A lower thump as the player is hit.
  playerHit: { source: 'sine', notes: [{ freq: 120, to: 55, at: 0, dur: 0.24 }], attack: 0.006, level: 1 },
  // A rising chirp for a heal: a bug's heal in a fight, and the player's own at a rest stop or on the walk down.
  heal: { source: 'sine', notes: [{ freq: 520, to: 1040, at: 0, dur: 0.2 }], attack: 0.012, level: 0.5 },
  // A clack as a block soaks the hit: a short knock of mid noise.
  block: { source: 'noise', notes: [{ freq: 1600, at: 0, dur: 0.07 }], attack: 0.005, level: 0.75 },
  // A short two-note rise for a passed test.
  testPass: {
    source: 'triangle',
    notes: [
      { freq: 660, at: 0, dur: 0.09 },
      { freq: 880, at: 0.09, dur: 0.14 },
    ],
    attack: 0.006,
    level: 0.55,
  },
  // A short fall for a failed test.
  testFail: { source: 'triangle', notes: [{ freq: 440, to: 300, at: 0, dur: 0.2 }], attack: 0.006, level: 0.55 },
  // A three-note flourish (C, E, G) for a won fight.
  fightWon: {
    source: 'triangle',
    notes: [
      { freq: 523.25, at: 0, dur: 0.1 },
      { freq: 659.25, at: 0.1, dur: 0.1 },
      { freq: 783.99, at: 0.2, dur: 0.26 },
    ],
    attack: 0.008,
    level: 0.55,
  },
  // A slow two-note fall (G down to E flat) for a lost run.
  runLost: {
    source: 'sine',
    notes: [
      { freq: 392, at: 0, dur: 0.22 },
      { freq: 311.13, at: 0.22, dur: 0.26 },
    ],
    attack: 0.02,
    level: 0.6,
  },
  // A coin tick (B then E) for spent Bug Bounty.
  spend: {
    source: 'square',
    notes: [
      { freq: 987.77, at: 0, dur: 0.05 },
      { freq: 1318.51, at: 0.05, dur: 0.12 },
    ],
    attack: 0.005,
    level: 0.22,
  },
}

/** One point of an envelope: the gain reached at a time, in seconds from the effect's start. */
export interface EnvelopePoint {
  value: number
  at: number
}

// Returns how long an effect lasts, in seconds: the end of its last note.
export function recipeLength(recipe: Recipe): number {
  return Math.max(...recipe.notes.map((note) => note.at + note.dur))
}

// Works out one note's envelope at a volume: silence, the attack to the peak, a quick fall to a third, then down to silence at the note's end.
export function envelope(recipe: Recipe, note: Note, volume: Volume): EnvelopePoint[] {
  const peak = VOLUME_GAIN[volume] * Math.min(1, recipe.level)
  const top = note.at + recipe.attack
  return [
    { value: 0, at: note.at },
    { value: peak, at: top },
    { value: peak * 0.3, at: top + (note.dur - recipe.attack) * 0.35 },
    { value: 0, at: note.at + note.dur },
  ]
}

// Calls something that may throw or return a promise that rejects, and ignores both.
function quietly(call: () => unknown): void {
  try {
    void Promise.resolve(call()).catch(() => undefined)
  } catch {
    // A browser that refuses audio stays silent.
  }
}

// Makes a short buffer of fixed white noise, the same every time.
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  const length = Math.ceil(ctx.sampleRate * 0.5)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let seed = 22222
  for (let i = 0; i < length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed / 2147483648 - 1
  }
  return buffer
}

// Schedules one note: its source, a band filter for noise, and its envelope on a gain node of its own.
function scheduleNote(ctx: AudioContext, recipe: Recipe, note: Note, volume: Volume, noise: () => AudioBuffer): void {
  const start = ctx.currentTime
  const gain = ctx.createGain()
  for (const [i, point] of envelope(recipe, note, volume).entries()) {
    if (i === 0) gain.gain.setValueAtTime(point.value, start + point.at)
    else gain.gain.linearRampToValueAtTime(point.value, start + point.at)
  }
  gain.connect(ctx.destination)
  let source: AudioScheduledSourceNode
  if (recipe.source === 'noise') {
    const buffer = ctx.createBufferSource()
    buffer.buffer = noise()
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.setValueAtTime(note.freq, start)
    buffer.connect(band).connect(gain)
    source = buffer
  } else {
    const osc = ctx.createOscillator()
    osc.type = recipe.source
    osc.frequency.setValueAtTime(note.freq, start + note.at)
    if (note.to !== undefined) osc.frequency.exponentialRampToValueAtTime(note.to, start + note.at + note.dur)
    osc.connect(gain)
    source = osc
  }
  source.start(start + note.at)
  source.stop(start + note.at + note.dur + 0.02)
}

// Makes the sound player. Nothing is made until unlock, which the first press calls; makeContext may return null or throw, and then the game is silent.
export function createSoundPlayer(makeContext: () => AudioContext | null): SoundPlayer {
  let ctx: AudioContext | null = null
  let tried = false
  let noise: AudioBuffer | null = null
  return {
    // Makes the one audio context, on the first call only, and asks it to start.
    unlock() {
      if (!tried) {
        tried = true
        try {
          ctx = makeContext()
        } catch {
          ctx = null
        }
      }
      const c = ctx
      if (c) quietly(() => c.resume())
    },
    // Plays one effect at a volume, if the context is running; anything the browser refuses is dropped.
    play(sfx, volume) {
      const c = ctx
      if (!c || c.state !== 'running') return
      try {
        const recipe = RECIPES[sfx]
        for (const note of recipe.notes) scheduleNote(c, recipe, note, volume, () => (noise ??= noiseBuffer(c)))
      } catch {
        // A sound that can't be made is left out; the words on screen still say what happened.
      }
    },
    // Suspends the context while the page is hidden.
    suspend() {
      const c = ctx
      if (c) quietly(() => c.suspend())
    },
    // Resumes the context when the page shows again.
    resume() {
      const c = ctx
      if (c) quietly(() => c.resume())
    },
  }
}
