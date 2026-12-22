/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.4
 * Intent: Gives every screen the sound: useSound plays an effect at the player's volume, or nothing when the sound switch is off; Settings passes a volume to play its sample. The player itself loads on the first press with sound on (or on the Settings press that turns it on), keeps waking its audio context inside each later press until it runs, and is suspended while the page is hidden.
 * Decision: Only this small provider sits in the first screen; the recipes and the Web Audio player are a lazy chunk fetched on the first pointerdown or keydown with sound on, so sound costs the first screen almost nothing, nothing can play on load, and a player who keeps sound off never gets an audio context at all. The audio context is still made and resumed inside that first press, before the chunk arrives, because some browsers only let audio start during a press. A touch's pointerdown grants no audio (a touch only counts as it lifts), and Safari only lets resume work inside the press itself, so the context made there can stay suspended: until it runs, every pointerup, touchend, click and keydown calls resume again, right inside that press, and the listeners go once it runs. A Settings sample asked for while the player is still loading plays once it arrives, so turning sound on is heard; any other sound asked for before then is dropped, never played late. The loader is passed in so tests can hand in a fake player. Any failure along the way (no AudioContext, a constructor that throws, a resume that rejects, a chunk that fails to load) leaves the game silent and never throws, since every sound has words beside it. Reduced motion does not touch sound; only the sound switch does. Arrival sounds are keyed by what arrived (a report, a run), so the bug report's flourish plays once even when the player comes back to it from The Repo. Version 1.2 (stage 5, Task 11): an arrival with no effect (a won run's end, a report reached by Continue run) still counts as heard, so showing the same thing again never plays its sound late. Version 1.3 (stage 6, Task 8): on an iPhone a phone call, Siri or another app's audio moves a running context to interrupted (or suspended) while the page stays showing, and from then on only a press can resume it, but the press listeners had gone once it first ran. So the context's statechange is watched too: when it leaves running while the page shows, the press listeners come back, resume it inside the next press, and go again once it runs, exactly as on first load. While the page is hidden nothing is added, since showing the page again resumes the player through the visibility path. Version 1.4 (stage 6, Task 8 fix round 1): an answered call usually hides Safari, and when the page shows again the visibility path's resume comes outside a press, which an iPhone may refuse or hold, so the context stays stopped and no statechange comes. So showing the page is watched too: when the page shows and the context isn't running, the press listeners come back and the next press resumes it; if the visibility resume did work, the next press finds it running and just lets them go. Every listener a woken context adds (the presses, its statechange, the page's visibility) is let go when the game unmounts, so none outlive it.
 */
import { createContext, useCallback, useContext, useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { Volume } from '../core/save.ts'
import type { Sfx, SoundPlayer } from '../sound/sfx.ts'
import { useGame } from './GameProvider.tsx'

/** Loads the sound player; called once, during the player's first press. */
export type LoadSound = () => Promise<SoundPlayer>

/** Plays an effect at the saved volume, or at the volume given (Settings' sample, which plays even as sound is switched on). */
type Play = (sfx: Sfx, at?: Volume) => void

const SoundContext = createContext<Play>(() => undefined)

// Makes the browser's audio context, or null when there is none or it can't be made.
function browserContext(): AudioContext | null {
  const Context = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  try {
    return Context ? new Context() : null
  } catch {
    return null
  }
}

/** The presses that may let audio start: a touch only does as it lifts, and Safari only resumes inside a press. */
const WAKE = ['pointerup', 'touchend', 'click', 'keydown']

/** Lets go of the listeners each woken context added; the provider calls them as it unmounts. */
const watching = new Set<() => void>()

// Resumes the context inside this press, and inside every later one until it runs; then stops listening, and listens again whenever the context is found stopped while the page shows.
function wake(ctx: AudioContext): void {
  // Resumes the context during a press, or stops listening once it runs.
  const again = () => {
    if (ctx.state === 'running') return WAKE.forEach((e) => removeEventListener(e, again, true))
    try {
      void ctx.resume().catch(() => undefined)
    } catch {
      // The next press asks again.
    }
  }
  // Listens for presses again when the context is stopped while the page shows: a call or another app's audio stopped it, or the page came back and its resume outside a press was refused; adding the same listener twice adds it once.
  const stopped = () => {
    if (ctx.state !== 'running' && !document.hidden) WAKE.forEach((e) => addEventListener(e, again, true))
  }
  again()
  WAKE.forEach((e) => addEventListener(e, again, true))
  document.addEventListener('visibilitychange', stopped)
  try {
    ctx.addEventListener('statechange', stopped)
  } catch {
    // A context that can't be watched still wakes on the presses after the first.
  }
  watching.add(() => {
    WAKE.forEach((e) => removeEventListener(e, again, true))
    document.removeEventListener('visibilitychange', stopped)
    try {
      ctx.removeEventListener('statechange', stopped)
    } catch {
      // A context that couldn't be watched has nothing to let go.
    }
  })
}

// Makes the context during the press and keeps waking it, then fetches the player and hands it that context.
const realSound: LoadSound = () => {
  const ctx = browserContext()
  if (ctx) wake(ctx)
  return import('../sound/sfx.ts').then((sfx) => sfx.createSoundPlayer(() => ctx))
}

// Gives a screen the play function: an effect at the saved volume, or nothing when sound is off; with a volume given (Settings' sample) it plays at that volume.
export function useSound(): Play {
  return useContext(SoundContext)
}

/** What the last arrival sound played for, so a screen shown again for the same thing (back from The Repo, or StrictMode's second effect) stays quiet. */
let heard: unknown

// Plays an effect when a screen arrives for something new, keyed by that thing (a report, a run); none when given null, though the arrival still counts, so the same thing shown again stays quiet.
export function useSoundOnArrive(sfx: Sfx | null, key: object): void {
  const play = useSound()
  useEffect(() => {
    if (heard === key) return
    heard = key
    if (sfx) play(sfx)
  }, [play, sfx, key])
}

// Holds the sound player for its children: loaded on the first press with sound on, suspended while the page is hidden, silent when sound is off.
export function SoundProvider({ load = realSound, children }: { load?: LoadSound; children: ReactNode }) {
  const { sound, volume } = useGame().state.save.settings
  const player = useRef<SoundPlayer | null>(null)
  const loading = useRef<Promise<void> | null>(null)

  // Loads the player once, during a press, then lets it make its context; later calls get the same load.
  const start = useCallback(
    () =>
      (loading.current ??= load().then(
        (p) => {
          player.current = p
          p.unlock()
        },
        () => undefined,
      )),
    [load],
  )

  // Lets go of every woken context's listeners when the game unmounts.
  useEffect(
    () => () => {
      watching.forEach((stop) => stop())
      watching.clear()
    },
    [],
  )

  useEffect(() => {
    // Starts the sound on a press, only while the sound switch is on.
    const press = () => sound && start()
    // Suspends the sound while the page is hidden and resumes it when it shows.
    const onVisibility = () => (document.hidden ? player.current?.suspend() : player.current?.resume())
    addEventListener('pointerdown', press, true)
    addEventListener('keydown', press, true)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      removeEventListener('pointerdown', press, true)
      removeEventListener('keydown', press, true)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [start, sound])

  // Plays an effect at the given volume, or at the saved one when sound is on; a given volume (Settings' sample) comes from a press, so it may start the sound and plays once the player loads.
  const play = useCallback<Play>(
    (sfx, at) => {
      const level = at ?? (sound ? volume : null)
      if (!level) return
      if (player.current) player.current.play(sfx, level)
      else if (at) void start().then(() => player.current?.play(sfx, level))
    },
    [start, sound, volume],
  )
  return <SoundContext.Provider value={play}>{children}</SoundContext.Provider>
}
