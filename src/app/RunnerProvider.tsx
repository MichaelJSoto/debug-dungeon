/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: Holds the Python runner for the whole run: made when a run starts so Python loads in the background during the first card fights, and thrown away when the run ends.
 * Decision: The runner is made by a factory the app is given, so tests hand in a fake and the browser gets the real sandboxed worker. A factory that throws (no Worker in the page) or a boot that fails both read as failed, so the typed screen can offer Try again instead of breaking. Try again throws the old runner away and makes a new one. A boot that fails asks the site whether a newer version is online, because the files Pyodide needs may have been replaced by a deploy. A browser that can't run Python at all (see support.ts) never gets a runner; its status is unsupported from the start, so nothing tries to boot. The runner waits until the first fight is on screen (its arena loaded or failed), because the phone speed check found Pyodide's download slowing that fight; a run picked up past its first room starts it at once. Typed rooms only come after a fight, so Python still has the card fights to load in.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPythonRunner } from '../runner/pythonRunner.ts'
import type { PythonRunner } from '../runner/pythonRunner.ts'
import type { RoundResult } from '../runner/types.ts'
import { useGame } from './GameProvider.tsx'
import { useUpdateCheck } from './useUpdateCheck.ts'

/** Where the runner is: still booting, ready for rounds, failed to load, or never made because the browser can't run Python. */
export type RunnerStatus = 'loading' | 'ready' | 'failed' | 'unsupported'

/** What the typed screen can do with the runner. */
export interface RunnerApi {
  status: RunnerStatus
  run(challengeId: string, code: string): Promise<RoundResult>
  retry(): void
  fightShown(): void
}

/** Makes a runner; the app's default is the real sandboxed Pyodide worker. */
export type RunnerFactory = () => PythonRunner

const RunnerContext = createContext<RunnerApi | null>(null)

// Makes the real runner used in the browser.
export function realRunner(): PythonRunner {
  return createPythonRunner()
}

// Gives a screen the runner; only works inside RunnerProvider.
export function useRunner(): RunnerApi {
  const api = useContext(RunnerContext)
  if (api === null) throw new Error('useRunner must be used inside RunnerProvider')
  return api
}

// Keeps one runner alive while a run is going and shares it with the screens; supported false means the browser can't run Python.
export function RunnerProvider({ create, supported = true, children }: { create: RunnerFactory; supported?: boolean; children: ReactNode }) {
  const { state } = useGame()
  const [fightUp, setFightUp] = useState(false)
  const [go, setGo] = useState(false)
  const pastFirstRoom = state.visited.length > 0 && state.screen !== 'fight'

  // Starts the runner once the first fight is up or the run is past its first room, and resets when the run ends.
  useEffect(() => {
    if (state.run === null) {
      setGo(false)
      setFightUp(false)
    } else if (fightUp || pastFirstRoom) setGo(true)
  }, [state.run, fightUp, pastFirstRoom])

  const active = state.run !== null && supported && go
  const runner = useRef<PythonRunner | null>(null)
  const factory = useRef(create)
  const { check } = useUpdateCheck()
  const checkRef = useRef(check)
  checkRef.current = check

  // Keeps the latest factory without remaking the runner when the app re-renders.
  useEffect(() => {
    factory.current = create
  }, [create])
  const [status, setStatus] = useState<RunnerStatus>('loading')
  const [generation, setGeneration] = useState(0)

  useEffect(() => {
    if (!active) return
    let live = true
    let made: PythonRunner | null = null
    try {
      made = factory.current()
    } catch {
      setStatus('failed')
      return
    }
    runner.current = made
    setStatus('loading')
    made.ready.then(
      () => live && setStatus('ready'),
      () => {
        if (!live) return
        setStatus('failed')
        checkRef.current()
      },
    )
    return () => {
      live = false
      if (runner.current === made) runner.current = null
      made?.dispose()
    }
  }, [active, generation])

  // Runs one round on the current runner; with no runner there is nothing to run, so it rejects.
  const run = useCallback((challengeId: string, code: string) => {
    const current = runner.current
    if (current === null) return Promise.reject(new Error('The Python runner is not available.'))
    return current.run(challengeId, code)
  }, [])

  // Throws the runner away and makes a fresh one.
  const retry = useCallback(() => setGeneration((g) => g + 1), [])

  // Notes that a fight is on screen, so Python can start loading behind it.
  const fightShown = useCallback(() => setFightUp(true), [])

  const shownStatus: RunnerStatus = supported ? status : 'unsupported'
  const api = useMemo<RunnerApi>(() => ({ status: shownStatus, run, retry, fightShown }), [shownStatus, run, retry, fightShown])
  return <RunnerContext.Provider value={api}>{children}</RunnerContext.Provider>
}
