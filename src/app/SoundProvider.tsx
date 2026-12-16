/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.0
 * Intent: Gives every screen the sound: useSound plays an effect at the player's volume, or nothing when the sound switch is off; Settings passes a volume to play its sample. The player itself loads on the first press anywhere and is suspended while the page is hidden.
 * Decision: Only this small provider sits in the first screen; the recipes and the Web Audio player are a lazy chunk fetched on the first pointerdown or keydown, so sound costs the first screen almost nothing and nothing can play on load. The audio context is still made and resumed inside that first press, before the chunk arrives, because some browsers only let audio start during a press. The loader is passed in so tests can hand in a fake player. Any failure along the way (no AudioContext, a constructor that throws, a resume that rejects, a chunk that fails to load) leaves the game silent and never throws, since every sound has words beside it. Reduced motion does not touch sound; only the sound switch does.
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

// Makes and resumes the context during the press, then fetches the player and hands it that context.
const realSound: LoadSound = () => {
  const ctx = browserContext()
  try {
    void ctx?.resume().catch(() => undefined)
  } catch {
    // The player asks again once it loads.
  }
  return import('../sound/sfx.ts').then((sfx) => sfx.createSoundPlayer(() => ctx))
}

// Gives a screen the play function: an effect at the saved volume, or nothing when sound is off; with a volume given (Settings' sample) it plays at that volume.
export function useSound(): Play {
  return useContext(SoundContext)
}

// Plays an effect once when a screen arrives, never again on later renders.
export function useSoundOnArrive(sfx: Sfx): void {
  const play = useSound()
  const played = useRef(false)
  useEffect(() => {
    if (played.current) return
    played.current = true
    play(sfx)
  }, [play, sfx])
}

// Holds the sound player for its children: loaded on the first press, suspended while the page is hidden, silent when sound is off.
export function SoundProvider({ load = realSound, children }: { load?: LoadSound; children: ReactNode }) {
  const { sound, volume } = useGame().state.save.settings
  const player = useRef<SoundPlayer | null>(null)
  const started = useRef(false)

  useEffect(() => {
    // Loads the player on the first press only, then lets it make its context.
    const unlock = () => {
      if (started.current) return
      started.current = true
      removeEventListener('pointerdown', unlock, true)
      removeEventListener('keydown', unlock, true)
      load().then(
        (p) => {
          player.current = p
          p.unlock()
        },
        () => undefined,
      )
    }
    // Suspends the sound while the page is hidden and resumes it when it shows.
    const onVisibility = () => (document.hidden ? player.current?.suspend() : player.current?.resume())
    addEventListener('pointerdown', unlock, true)
    addEventListener('keydown', unlock, true)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      removeEventListener('pointerdown', unlock, true)
      removeEventListener('keydown', unlock, true)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [load])

  // Plays an effect at the given volume, or at the saved one when sound is on.
  const play = useCallback<Play>(
    (sfx, at) => {
      const level = at ?? (sound ? volume : null)
      if (level) player.current?.play(sfx, level)
    },
    [sound, volume],
  )
  return <SoundContext.Provider value={play}>{children}</SoundContext.Provider>
}
