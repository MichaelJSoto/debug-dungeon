/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.0
 * Intent: Checks the sound player and its recipes: nothing is made before the first press, one context is made on unlock, every recipe is short and soft at its ends, the volume sets the gain, and a browser with no audio or one that refuses to resume stays silent without an error.
 * Decision: A fake AudioContext records every node and every gain change, so the tests read exactly what would reach the speakers without needing audio output. The envelope test reads the same envelope points the player schedules, sampled every millisecond, so a click at the start, a peak above the volume or a tail past half a second fails here and not in someone's ears.
 */
import { expect, test, vi } from 'vitest'
import { RECIPES, VOLUME_GAIN, createSoundPlayer, envelope, recipeLength } from '../../src/sound/sfx.ts'
import type { Sfx } from '../../src/sound/sfx.ts'
import type { Volume } from '../../src/core/save.ts'

/** One scheduled gain change: the value and the time it is reached. */
interface GainPoint {
  value: number
  at: number
}

/** A stand-in for an AudioParam that keeps every value it is asked to reach. */
class FakeParam {
  value = 0
  points: GainPoint[] = []
  // Records a value set at a time.
  setValueAtTime(value: number, at: number) {
    this.points.push({ value, at })
    return this
  }
  // Records a ramp's end value and time.
  linearRampToValueAtTime(value: number, at: number) {
    this.points.push({ value, at })
    return this
  }
  // Records an exponential ramp's end value and time.
  exponentialRampToValueAtTime(value: number, at: number) {
    this.points.push({ value, at })
    return this
  }
}

/** A stand-in for any audio node: connects, starts and stops without sound. */
class FakeNode {
  gain = new FakeParam()
  frequency = new FakeParam()
  type = ''
  buffer: unknown = null
  started: number[] = []
  // Pretends to connect to the next node and returns it, as the real one does.
  connect<T>(next: T): T {
    return next
  }
  // Records when the source would start.
  start(at = 0) {
    this.started.push(at)
  }
  // Pretends to stop the source.
  stop() {}
}

/** A fake AudioContext that keeps every node it makes, with a resume that can be made to reject. */
class FakeContext {
  state: 'suspended' | 'running' | 'closed' = 'suspended'
  currentTime = 0
  destination = new FakeNode()
  sampleRate = 8000
  gains: FakeNode[] = []
  sources: FakeNode[] = []
  calls: string[] = []
  private readonly refuse: boolean
  // Makes a context that refuses to resume when refuse is true.
  constructor(refuse = false) {
    this.refuse = refuse
  }
  // Resumes, or rejects the way a browser that refuses audio does.
  resume() {
    this.calls.push('resume')
    if (this.refuse) return Promise.reject(new Error('not allowed'))
    this.state = 'running'
    return Promise.resolve()
  }
  // Suspends the context.
  suspend() {
    this.calls.push('suspend')
    this.state = 'suspended'
    return Promise.resolve()
  }
  // Makes a gain node and keeps it.
  createGain() {
    const node = new FakeNode()
    this.gains.push(node)
    return node
  }
  // Makes an oscillator and keeps it.
  createOscillator() {
    const node = new FakeNode()
    this.sources.push(node)
    return node
  }
  // Makes a buffer source and keeps it.
  createBufferSource() {
    const node = new FakeNode()
    this.sources.push(node)
    return node
  }
  // Makes a filter.
  createBiquadFilter() {
    return new FakeNode()
  }
  // Makes a buffer with one channel of the given length.
  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length)
    return { getChannelData: () => data }
  }
}

/** Every effect name, from the recipe table. */
const ALL = Object.keys(RECIPES) as Sfx[]

/** Every volume. */
const VOLUMES = Object.keys(VOLUME_GAIN) as Volume[]

// Makes a player over one fake context and hands back both, with a spy on how often the context was made.
function playerWith(ctx: FakeContext | null) {
  const make = vi.fn(() => ctx as unknown as AudioContext | null)
  return { player: createSoundPlayer(make), make }
}

// Lets a resolved or rejected promise settle.
async function settle() {
  await new Promise((r) => setTimeout(r, 0))
}

// Checks the player makes no context and plays nothing until it is unlocked by a press.
test('nothingIsCreatedBeforeTheFirstPress', () => {
  const ctx = new FakeContext()
  const { player, make } = playerWith(ctx)
  player.play('cardPlayed', 'medium')
  player.resume()
  expect(make).not.toHaveBeenCalled()
  expect(ctx.sources).toHaveLength(0)
})

// Checks unlocking makes one context and resumes it, however often it is called.
test('unlockCreatesOneContext', async () => {
  const ctx = new FakeContext()
  const { player, make } = playerWith(ctx)
  player.unlock()
  player.unlock()
  await settle()
  expect(make).toHaveBeenCalledTimes(1)
  expect(ctx.state).toBe('running')
  player.play('bugHit', 'medium')
  expect(ctx.sources.length).toBeGreaterThan(0)
})

// Checks every effect ends inside half a second, at its own length and in what it schedules.
test('everyRecipeIsUnderHalfASecond', async () => {
  for (const sfx of ALL) {
    expect(recipeLength(RECIPES[sfx]), sfx).toBeLessThan(0.5)
    const ctx = new FakeContext()
    const { player } = playerWith(ctx)
    player.unlock()
    await settle()
    player.play(sfx, 'loud')
    const last = Math.max(...ctx.gains.flatMap((g) => g.gain.points.map((p) => p.at)))
    expect(last, sfx).toBeLessThan(0.5)
  }
})

// Checks each recipe's envelope: at least 5 ms of attack, never louder than the volume, and silent at its end.
test('every recipe has a soft envelope that never passes its volume', () => {
  for (const sfx of ALL) {
    const recipe = RECIPES[sfx]
    expect(recipe.attack, sfx).toBeGreaterThanOrEqual(0.005)
    for (const volume of VOLUMES) {
      const notes = recipe.notes.map((note) => envelope(recipe, note, volume))
      for (const points of notes) {
        expect(points[0].value, sfx).toBe(0)
        const peakAt = points.findIndex((p) => p.value === Math.max(...points.map((q) => q.value)))
        expect(points[peakAt].at - points[0].at, sfx).toBeGreaterThanOrEqual(0.005 - 1e-9)
        expect(points[points.length - 1].value, sfx).toBe(0)
      }
      for (let ms = 0; ms <= 500; ms += 1) {
        const t = ms / 1000
        const sum = notes.reduce((total, points) => total + gainAt(points, t), 0)
        expect(sum, `${sfx} at ${ms} ms`).toBeLessThanOrEqual(VOLUME_GAIN[volume] + 1e-9)
      }
    }
  }
})

// Reads a piecewise straight envelope's gain at a time; outside it the gain is zero.
function gainAt(points: GainPoint[], t: number): number {
  if (t <= points[0].at || t >= points[points.length - 1].at) return 0
  const i = points.findIndex((p) => p.at >= t)
  const a = points[i - 1]
  const b = points[i]
  return a.value + ((b.value - a.value) * (t - a.at)) / (b.at - a.at)
}

// Checks the loudest point an effect reaches follows the volume: Quiet 0.15, Medium 0.35, Loud 0.6.
test('volumeSetsTheGain', async () => {
  expect(VOLUME_GAIN).toEqual({ quiet: 0.15, medium: 0.35, loud: 0.6 })
  const peaks: number[] = []
  for (const volume of VOLUMES) {
    const ctx = new FakeContext()
    const { player } = playerWith(ctx)
    player.unlock()
    await settle()
    player.play('testPass', volume)
    const peak = Math.max(...ctx.gains.flatMap((g) => g.gain.points.map((p) => p.value)))
    expect(peak).toBeCloseTo(VOLUME_GAIN[volume] * RECIPES.testPass.level)
    peaks.push(peak)
  }
  expect(peaks[0]).toBeLessThan(peaks[1])
  expect(peaks[1]).toBeLessThan(peaks[2])
})

// Checks a browser with no AudioContext, or one whose constructor throws, plays silently and never throws.
test('noAudioContextPlaysSilently', () => {
  const none = createSoundPlayer(() => null)
  const throwing = createSoundPlayer(() => {
    throw new Error('no audio here')
  })
  for (const player of [none, throwing]) {
    expect(() => {
      player.unlock()
      for (const sfx of ALL) player.play(sfx, 'loud')
      player.suspend()
      player.resume()
    }).not.toThrow()
  }
})

// Checks a resume that rejects is caught inside the player, so no error escapes and nothing plays.
test('resumeRejectionIsSwallowed', async () => {
  const unhandled = vi.fn()
  process.on('unhandledRejection', unhandled)
  const ctx = new FakeContext(true)
  const { player } = playerWith(ctx)
  expect(() => player.unlock()).not.toThrow()
  expect(() => player.resume()).not.toThrow()
  player.play('fightWon', 'medium')
  await settle()
  await settle()
  process.off('unhandledRejection', unhandled)
  expect(unhandled).not.toHaveBeenCalled()
  expect(ctx.calls.filter((c) => c === 'resume').length).toBeGreaterThan(0)
  expect(ctx.sources).toHaveLength(0)
})

// Checks suspend and resume reach the context once it exists.
test('suspend and resume pass through to the context', async () => {
  const ctx = new FakeContext()
  const { player } = playerWith(ctx)
  player.unlock()
  await settle()
  player.suspend()
  expect(ctx.state).toBe('suspended')
  player.resume()
  await settle()
  expect(ctx.state).toBe('running')
})
