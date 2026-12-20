/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.4
 * Intent: Holds the game for every screen: loads the save and any saved run, runs the game flow, writes the save and the run log when they change, and puts the player's settings on the page.
 * Decision: The game flow stays pure, so everything that touches the browser lives here. The save is written only when the save object itself changes (a setting, or the end of a run), then the run log, so the bank is always stored before the run that paid it is cleared; a failed write goes back into the flow as saveResult, so the note shows and the run carries on. Tests may hand in a starting state, so a screen can be tested from the middle of a run; that state has no run log. runSaved tells The Repo a run is on the go, either kept in the log for Continue or open behind it (a report's concept link), since perks are bought only between runs. Version 1.4 (stage 5, Task 11): screens also get resumedReport, the bug report Continue run landed on, so the report screen plays no second flourish after a reload.
 */
import { createContext, useContext, useEffect, useReducer, useRef } from 'react'
import type { ReactNode } from 'react'
import { writeSave } from '../core/save.ts'
import type { GameState } from '../game/flow.ts'
import type { GameAction } from '../game/actions.ts'
import { clearRunLog, writeRunLog } from '../game/runLog.ts'
import { applySettings } from '../ui/applySettings.ts'
import { appReducer, loadAppState } from './appState.ts'
import type { AppState } from './appState.ts'
import { systemReducedMotion } from './browser.ts'

/** What every screen gets from the provider. */
export interface GameContextValue {
  state: GameState
  dispatch: (action: GameAction) => void
  /** True on the title when a saved run can be continued. */
  canContinue: boolean
  /** True while a run is on the go: saved for Continue, or open behind The Repo. Perks can't be bought then. */
  runSaved: boolean
  /** The bug report Continue run landed on, so its screen doesn't play the won fight's flourish a second time; null when it landed elsewhere. */
  resumedReport: GameState['report']
}

const GameContext = createContext<GameContextValue | null>(null)

// Gives a screen the game state and the dispatch function; fails loudly outside the provider.
export function useGame(): GameContextValue {
  const value = useContext(GameContext)
  if (value === null) throw new Error('useGame must be used inside GameProvider')
  return value
}

// Builds the first app state: the test's starting state if one is given, otherwise whatever the storage holds.
function firstState(storage: Storage | null, initial: GameState | undefined): AppState {
  return initial ? { game: initial, log: null } : loadAppState(storage)
}

// Runs the game for its children and keeps the save, the run log and the page's look in step with it.
export function GameProvider({ storage, initial, children }: { storage: Storage | null; initial?: GameState; children: ReactNode }) {
  const [app, dispatch] = useReducer(appReducer, undefined, () => firstState(storage, initial))
  const state = app.game
  const written = useRef(state.save)
  const writtenLog = useRef(app.log)

  useEffect(() => {
    applySettings(document.documentElement, state.save.settings, systemReducedMotion())
  }, [state.save.settings])

  useEffect(() => {
    if (state.save === written.current) return
    written.current = state.save
    dispatch({ type: 'saveResult', ok: writeSave(storage, state.save) })
  }, [state.save, storage])

  useEffect(() => {
    if (app.log === writtenLog.current) return
    writtenLog.current = app.log
    if (app.log === null) clearRunLog(storage)
    else if (!writeRunLog(storage, app.log)) dispatch({ type: 'saveResult', ok: false })
  }, [app.log, storage])

  const canContinue = app.log !== null && state.screen === 'title'
  const runSaved = app.log !== null || (state.run !== null && state.screen !== 'runEnd')
  const resumedReport = app.resumedReport ?? null
  return <GameContext.Provider value={{ state, dispatch, canContinue, runSaved, resumedReport }}>{children}</GameContext.Provider>
}
