/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Holds the game for every screen: loads the save, runs the game flow, writes the save when it changes and puts the player's settings on the page.
 * Decision: The game flow stays pure, so everything that touches the browser lives here. The save is written only when the save object itself changes (a setting, or the end of a run), and the result goes back into the flow as saveResult, so a failed write shows its note and the run carries on. Tests may hand in a starting state, so a screen can be tested from the middle of a run.
 */
import { createContext, useContext, useEffect, useReducer, useRef } from 'react'
import type { ReactNode } from 'react'
import { loadSave, writeSave } from '../core/save.ts'
import { gameReducer, initialGame } from '../game/flow.ts'
import type { GameState } from '../game/flow.ts'
import type { GameAction } from '../game/actions.ts'
import { applySettings } from '../ui/applySettings.ts'
import { systemReducedMotion } from './browser.ts'

/** What every screen gets from the provider. */
export interface GameContextValue {
  state: GameState
  dispatch: (action: GameAction) => void
}

const GameContext = createContext<GameContextValue | null>(null)

// Gives a screen the game state and the dispatch function; fails loudly outside the provider.
export function useGame(): GameContextValue {
  const value = useContext(GameContext)
  if (value === null) throw new Error('useGame must be used inside GameProvider')
  return value
}

// Builds the first game state from whatever the storage holds.
function loadGame(storage: Storage | null): GameState {
  const { data, saveFailed } = loadSave(storage)
  return initialGame(data, saveFailed)
}

// Runs the game for its children and keeps the save and the page's look in step with it.
export function GameProvider({ storage, initial, children }: { storage: Storage | null; initial?: GameState; children: ReactNode }) {
  const [state, dispatch] = useReducer(gameReducer, storage, (s) => initial ?? loadGame(s))
  const written = useRef(state.save)

  useEffect(() => {
    applySettings(document.documentElement, state.save.settings, systemReducedMotion())
  }, [state.save.settings])

  useEffect(() => {
    if (state.save === written.current) return
    written.current = state.save
    dispatch({ type: 'saveResult', ok: writeSave(storage, state.save) })
  }, [state.save, storage])

  return <GameContext.Provider value={{ state, dispatch }}>{children}</GameContext.Provider>
}
