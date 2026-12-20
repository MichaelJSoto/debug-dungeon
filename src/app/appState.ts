/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: The app's state around the game: the game itself and the log of the run in progress, kept in step by one pure reducer, plus loading both from storage.
 * Decision: Keeping the log beside the game in one reducer means every action that changes the run is logged exactly once, an action the game ignores is never logged, and the provider only has to store what this returns. Going to the title keeps the log, so the run can be continued later; the end of a run clears it, so a finished run is never banked twice. Continue run plays the log back here, not in the game flow, because the flow never sees storage. For the same reason a perk can't be bought here while a run log is kept: buying spends the bank the log started from, which would strand the saved run, so it is refused with the note and nothing changes. Version 1.2 (stage 5, Task 11): Continue run notes the bug report it lands on, and every later state carries that note, so the report screen can tell a report reached by a reload from one just won and keep the flourish to the win.
 */
import { loadSave } from '../core/save.ts'
import type { GameAction } from '../game/actions.ts'
import { gameReducer, initialGame } from '../game/flow.ts'
import type { GameState } from '../game/flow.ts'
import { appendLog, clearRunLog, readRunLog, replayRun, shouldLog, startLog } from '../game/runLog.ts'
import type { RunLog } from '../game/runLog.ts'
import { BUILD_VERSION } from './version.ts'

/** The fixed note shown on the title when a saved run could not be carried over. */
export const RUN_DROPPED_NOTE =
  "This run was from an older version of the game, so it couldn't carry over. Your banked Bug Bounty and proved concepts are safe."

/** The game and the log of the run in progress, if there is one. */
export interface AppState {
  game: GameState
  log: RunLog | null
  /** The bug report Continue run landed on, if it landed on one: its flourish played when the fight was won, so it stays quiet now. */
  resumedReport?: GameState['report']
}

// Plays the saved run back from the title, keeping the page's current save-failed flag and noting the bug report it lands on, if any; a log that no longer replays is dropped with the note.
function continueRun(state: AppState): AppState {
  if (state.game.screen !== 'title' || state.log === null) return state
  const resumed = replayRun(state.game.save, state.log)
  if (resumed === null) return { game: { ...state.game, notes: ['runDropped'] }, log: null }
  return { game: { ...resumed, saveFailed: state.game.saveFailed }, log: state.log, resumedReport: resumed.report }
}

// Returns the app state after an action: the game moves as gameReducer says, and the run log starts, grows or clears to match.
export function appReducer(state: AppState, action: GameAction): AppState {
  if (action.type === 'continueRun') return continueRun(state)
  if (action.type === 'buyPerk' && state.log !== null) return { ...state, game: { ...state.game, notes: ['perksAfterRun'] } }
  const game = gameReducer(state.game, action)
  if (game === state.game) return state
  let log = state.log
  if (action.type === 'startTutorial' || action.type === 'startRun') log = startLog(game, action, BUILD_VERSION)
  else if (log !== null && shouldLog(action)) log = appendLog(log, action, game)
  if (game.screen === 'runEnd') log = null
  return { ...state, game, log }
}

// Loads the save and any saved run: a run that still replays is offered on the title, one that doesn't is cleared with a note.
export function loadAppState(storage: Storage | null): AppState {
  const { data, saveFailed } = loadSave(storage)
  const game = initialGame(data, saveFailed)
  const log = readRunLog(storage)
  if (log === null) return { game, log: null }
  if (replayRun(data, log) !== null) return { game, log }
  clearRunLog(storage)
  return { game: { ...game, notes: ['runDropped'] }, log: null }
}
