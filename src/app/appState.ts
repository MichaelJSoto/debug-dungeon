/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.4
 * Intent: The app's state around the game: the game itself and the log of the run in progress, kept in step by one pure reducer, plus loading both from storage.
 * Decision: Keeping the log beside the game in one reducer means every action that changes the run is logged exactly once, an action the game ignores is never logged, and the provider only has to store what this returns. Going to the title keeps the log, so the run can be continued later; the end of a run clears it, so a finished run is never banked twice. Continue run plays the log back here, not in the game flow, because the flow never sees storage. For the same reason a perk can't be bought here while a run log is kept: buying spends the bank the log started from, which would strand the saved run, so it is refused with the note and nothing changes. Version 1.2 (stage 5, Task 11): Continue run notes the bug report it lands on, and every later state carries that note, so the report screen can tell a report reached by a reload from one just won and keep the flourish to the win. Version 1.3 (stage 6, Task 11 fix round 1): a miss that takes the last HP now leaves the run on its lost round until Continue, and the bank is paid only then, so a run left there by a reload or a closed tab is ended when the page loads: the replayed run takes Continue, its share and proved tiers are written to the save, and the log is cleared only once the save is stored. The title then offers no Continue, perks can be bought, and a new run starts from the banked total. If the save can't be written the log stays in storage, and since the bank in storage never moved, a later load ends it again rather than paying twice; once the larger bank is stored, the old log no longer matches it and is refused. Going to the title from a lost round ends the run first for the same reason. Version 1.4 (stage 7): a run ended as the page loads leaves the runLost note, so a player who finds no Continue run on the title is told why and that their share is banked.
 */
import { loadSave, writeSave } from '../core/save.ts'
import type { GameAction } from '../game/actions.ts'
import { gameReducer, initialGame } from '../game/flow.ts'
import type { GameState } from '../game/flow.ts'
import { appendLog, clearRunLog, readRunLog, replayRun, shouldLog, startLog } from '../game/runLog.ts'
import type { RunLog } from '../game/runLog.ts'
import { BUILD_VERSION } from './version.ts'

/** The fixed note shown on the title when a saved run could not be carried over. */
export const RUN_DROPPED_NOTE =
  "This run was from an older version of the game, so it couldn't carry over. Your banked Bug Bounty and proved concepts are safe."

/** The fixed note shown on the title when loading the page ended a run left on its lost round. */
export const RUN_LOST_NOTE = 'Your last run ended when a miss took your last HP. Your share of its Bug Bounty is in the bank.'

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

// Says whether the game stands on a typed round lost to a miss that took the last HP, the one spot where a run is over but not yet banked.
function onLostRound(game: GameState): boolean {
  return game.screen === 'typed' && game.typed?.status === 'lost'
}

// Returns the app state after an action: the game moves as gameReducer says, and the run log starts, grows or clears to match.
export function appReducer(state: AppState, action: GameAction): AppState {
  if (action.type === 'continueRun') return continueRun(state)
  if (action.type === 'toTitle' && onLostRound(state.game)) return appReducer(appReducer(state, { type: 'continue' }), action)
  if (action.type === 'buyPerk' && state.log !== null) return { ...state, game: { ...state.game, notes: ['perksAfterRun'] } }
  const game = gameReducer(state.game, action)
  if (game === state.game) return state
  let log = state.log
  if (action.type === 'startTutorial' || action.type === 'startRun') log = startLog(game, action, BUILD_VERSION)
  else if (log !== null && shouldLog(action)) log = appendLog(log, action, game)
  if (game.screen === 'runEnd') log = null
  return { ...state, game, log }
}

// Ends a saved run that replays to its lost round, as Continue there would: the bank and proved tiers are written first and the log is cleared only once they are stored, so the run is banked once and the title says how it ended.
function settleLostRun(storage: Storage | null, lost: GameState, saveFailed: boolean): AppState {
  const ended = gameReducer(lost, { type: 'continue' })
  const written = writeSave(storage, ended.save)
  if (written) clearRunLog(storage)
  return { game: { ...initialGame(ended.save, saveFailed || !written), notes: ['runLost'] }, log: null }
}

// Loads the save and any saved run: a run that still replays is offered on the title, one that doesn't is cleared with a note, and one that replays to its lost round is ended and banked, with a note that says so.
export function loadAppState(storage: Storage | null): AppState {
  const { data, saveFailed } = loadSave(storage)
  const game = initialGame(data, saveFailed)
  const log = readRunLog(storage)
  if (log === null) return { game, log: null }
  const resumed = replayRun(data, log)
  if (resumed !== null && onLostRound(resumed)) return settleLostRun(storage, resumed, saveFailed)
  if (resumed !== null) return { game, log }
  clearRunLog(storage)
  return { game: { ...game, notes: ['runDropped'] }, log: null }
}
