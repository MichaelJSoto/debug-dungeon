/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.9
 * Intent: Keeps a run in progress as its list of actions, so a reload, a closed tab or a new version of the site can carry on the same run, on any of its three floors.
 * Decision: The game reducer is pure, so the actions are the whole run and replaying them rebuilds it exactly; each log also stores where the run stood (screen, room, HP, Bug Bounty, floor) and the bank when it started, and a replay that ends anywhere else, or a save that has banked since, is refused, so a stale or finished run is dropped rather than shown wrong or banked twice. The floor was added to the checkpoint for floor 2 and is optional: a log written by v0.3.0 has none and is read as floor 1, which is the only floor v0.3.0 had, so a run in progress on floor 1 replays and goes on. The log keeps version 1, since its shape only grew. A startRun records the perks the run started with (none when absent, as in every older log), so a replay builds the same run whatever the save owns later; buyPerk is never logged, and the app refuses it while a log is kept, so the bank a log started from can't change under it. passRoom is logged like any other move in a room; the reducer never looks at the runner, so a run with a pass replays to the same state on any browser. Version 1.4 (stage 5, Task 8): a run can be on floor 3, so the checkpoint's floor can be 3. Floors 1 and 2 build exactly as they did, so a v0.4.0 log saved on either floor replays and goes on; one saved on the Hydra's report that v0.4.0 then banked, or that logged the Hydra's Continue, no longer leads to its checkpoint (Continue now walks down to floor 3 instead of ending the run), so it is refused and the app drops it with the dropped-run note, never banking it twice. Version 1.5 (stage 5, Task 9): askDuck is logged, so a replayed run spends the same Rubber Ducks; ducks are built by the run itself (none, or one in the tutorial), so a v0.4.0 log, which never knew them, replays exactly as before with the same count. Version 1.6 (stage 5, Task 10 fix): an askDuck may carry the code the asked-about run was sent with, which must be text when present; an ask with none, as Task 9's logs hold, is still read and replays, spending its duck and showing no note. Version 1.7 (stage 6, Task 1): a startRun or startTutorial may carry rules, the rules marker that sets the full hint's price, which must be a whole number when present; a log with none, as every v0.5.0 log has, replays at the old price of 10, so a Beginner run that bought a full hint on v0.5.0 lands on its checkpoint. The log keeps version 1, since its shape only grew. Version 1.8 (stage 6, Task 2): walkthroughSeen is left off the logged types, since seeing a walkthrough changes the save, not the run; a replay never depends on which walkthroughs have shown, and a stored log that holds one is not read as a run log. Version 1.9 (stage 6, Task 11 fix round 1): a typed miss that takes the last HP leaves the run on its lost round until Continue, so a log can now end on that round and replays to it; the run is over then but not yet banked, and the app ends and banks it when the page loads rather than offering it to Continue.
 */
import { isPerkId } from '../core/perks.ts'
import type { SaveData } from '../core/save.ts'
import type { GameAction } from './actions.ts'
import { gameReducer, initialGame } from './flow.ts'
import type { GameState, Screen } from './flow.ts'

/** Where the run log is kept in localStorage. */
export const RUN_LOG_KEY = 'debug-dungeon:run:v1'

/** A run in progress: its actions, the build that made them, and where they lead. */
export interface RunLog {
  version: 1
  build: string
  bankedAtStart: number
  actions: GameAction[]
  /** Where the run stood after the last action; floor is missing in logs from v0.3.0, which means floor 1. */
  check: { screen: Screen; roomId: string | null; hp: number; bounty: number; floor?: 1 | 2 | 3 }
}

/** Action types the log may hold: every action that changes the run. */
const LOGGED_TYPES: ReadonlySet<string> = new Set([
  'startTutorial',
  'startRun',
  'enterRoom',
  'playCard',
  'takeBack',
  'endTurn',
  'typedResult',
  'typedStart',
  'useHint',
  'askDuck',
  'passRoom',
  'continue',
  'chooseReward',
  'shop',
  'rest',
  'descend',
])

/** Screens a run can be continued on. */
const SCREENS: ReadonlySet<string> = new Set(['map', 'fight', 'typed', 'report', 'reward', 'shop', 'rest', 'betweenFloors'])

// Says whether an action belongs in the run log; settings, save results and walkthroughs seen are about the app and the save, not the run, and going to the title keeps the run for later.
export function shouldLog(action: GameAction): boolean {
  return LOGGED_TYPES.has(action.type)
}

// Takes where the game stands now, for the log's checkpoint.
function checkpoint(state: GameState): RunLog['check'] {
  return { screen: state.screen, roomId: state.roomId, hp: state.run?.hp ?? 0, bounty: state.run?.bounty ?? 0, floor: state.run?.floor ?? 1 }
}

// Starts a new log from the action that began the run and the state just after it.
export function startLog(state: GameState, first: GameAction, build: string): RunLog {
  return { version: 1, build, bankedAtStart: state.save.bankedBounty, actions: [first], check: checkpoint(state) }
}

// Returns the log with one more action and the checkpoint of the state after it.
export function appendLog(log: RunLog, action: GameAction, after: GameState): RunLog {
  return { ...log, actions: [...log.actions, action], check: checkpoint(after) }
}

// Plays a log's actions from the title and returns the run, or null when the log is from a different save, does not lead to its checkpoint, or the run has ended; a run on its lost typed round has not ended yet, so it replays to that round, and the app ends and banks it on load.
export function replayRun(save: SaveData, log: RunLog): GameState | null {
  if (log.version !== 1 || save.bankedBounty !== log.bankedAtStart) return null
  const first = log.actions[0]?.type
  if (first !== 'startTutorial' && first !== 'startRun') return null
  let state: GameState
  try {
    state = log.actions.reduce(gameReducer, initialGame(save, false))
  } catch {
    return null
  }
  if (state.run === null || !SCREENS.has(state.screen)) return null
  const check = checkpoint(state)
  const same =
    check.screen === log.check.screen &&
    check.roomId === log.check.roomId &&
    check.hp === log.check.hp &&
    check.bounty === log.check.bounty &&
    check.floor === (log.check.floor ?? 1)
  return same ? state : null
}

// Checks a logged action's perks, if it has any, are a list of known perk ids.
function knownPerks(action: object): boolean {
  const perks = (action as { perks?: unknown }).perks
  return perks === undefined || (Array.isArray(perks) && perks.every(isPerkId))
}

// Checks a logged action's code, if it has any, is text.
function knownCode(action: object): boolean {
  const code = (action as { code?: unknown }).code
  return code === undefined || typeof code === 'string'
}

// Checks a logged action's rules marker, if it has one, is a whole number.
function knownRules(action: object): boolean {
  const rules = (action as { rules?: unknown }).rules
  return rules === undefined || (typeof rules === 'number' && Number.isInteger(rules) && rules >= 0)
}

// Checks stored data has the shape of a run log, with only known action types.
function isRunLog(value: unknown): value is RunLog {
  if (typeof value !== 'object' || value === null) return false
  const log = value as Partial<RunLog>
  const check = log.check as Partial<RunLog['check']> | undefined
  return (
    log.version === 1 &&
    typeof log.build === 'string' &&
    typeof log.bankedAtStart === 'number' &&
    Array.isArray(log.actions) &&
    log.actions.every((a) => typeof a === 'object' && a !== null && LOGGED_TYPES.has((a as { type?: string }).type ?? '') && knownPerks(a) && knownCode(a) && knownRules(a)) &&
    typeof check === 'object' &&
    check !== null &&
    typeof check.screen === 'string' &&
    typeof check.hp === 'number' &&
    typeof check.bounty === 'number' &&
    (check.floor === undefined || check.floor === 1 || check.floor === 2 || check.floor === 3) &&
    (check.roomId === null || typeof check.roomId === 'string')
  )
}

// Reads the stored run log, or null when there is none, it can't be read, or it isn't a run log.
export function readRunLog(storage: Storage | null): RunLog | null {
  try {
    const text = storage?.getItem(RUN_LOG_KEY)
    if (!text) return null
    const value: unknown = JSON.parse(text)
    return isRunLog(value) ? value : null
  } catch {
    return null
  }
}

// Stores the run log; returns false when storage is missing, full or refused.
export function writeRunLog(storage: Storage | null, log: RunLog): boolean {
  if (storage === null) return false
  try {
    storage.setItem(RUN_LOG_KEY, JSON.stringify(log))
    return true
  } catch {
    return false
  }
}

// Removes the stored run log; does nothing when storage is missing or refuses.
export function clearRunLog(storage: Storage | null): void {
  try {
    storage?.removeItem(RUN_LOG_KEY)
  } catch {
    // Nothing to do: a log that can't be removed is refused later by its checkpoint or bank.
  }
}
