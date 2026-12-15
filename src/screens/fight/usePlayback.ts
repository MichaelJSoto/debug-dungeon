/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Plays a turn's steps one after another, each for its own length, and lets the player skip to the end.
 * Decision: A step's callback runs when the step starts, so the arena, the numbers and the live region move together. Skipping drops the steps not yet played and goes straight to done, because the screen then shows the real after-turn state anyway. Nothing plays again until a new list of steps arrives.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { StageStep } from '../../arena/types.ts'

// Plays steps in order through onStep, then calls onDone; returns whether it is playing and a skip function.
export function usePlayback(
  steps: StageStep[],
  onStep: (s: StageStep) => void,
  onDone: () => void = () => undefined,
): { playing: boolean; skip(): void } {
  const [playing, setPlaying] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const finished = useRef(true)
  const callbacks = useRef({ onStep, onDone })
  callbacks.current = { onStep, onDone }

  // Stops any pending step and reports the playback as done, once.
  const finish = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
    if (finished.current) return
    finished.current = true
    setPlaying(false)
    callbacks.current.onDone()
  }, [])

  useEffect(() => {
    if (steps.length === 0) return
    finished.current = false
    setPlaying(true)
    // Plays the step at index i, then waits its length before the next one.
    const playFrom = (i: number) => {
      if (i >= steps.length) return finish()
      callbacks.current.onStep(steps[i])
      timer.current = setTimeout(() => playFrom(i + 1), steps[i].ms)
    }
    playFrom(0)
    return () => {
      if (timer.current !== null) clearTimeout(timer.current)
    }
  }, [steps, finish])

  return { playing, skip: finish }
}
