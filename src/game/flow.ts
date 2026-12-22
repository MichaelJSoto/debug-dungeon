/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 3.0
 * Intent: The game flow: one reducer that takes the player from the title through a run's rooms, fights, typed rounds, reports, rewards, shop and rest, down the stairs between floors, to the end of the run, and keeps the save up to date.
 * Decision: The reducer is pure. It never reads the clock, storage or the Python runner; callers pass seeds, times and runner results in actions, and every random choice comes from a fork of the run's seed (room:<id> for a room's fight and offers, room:<id>:turn:<n> for each End turn), so a run replays exactly. An action that does not fit the current screen returns the same state object, so a double tap does nothing. A tutorial typed room is a note from the senior dev, not a bug, so solving it goes straight back to the map with no report or pay; finishing the tutorial proves tiers 1, 2 and 3 at the end. fightAfterTurn gives the fight screen the same after-turn fight the reducer will make, so it can play the turn out before the screen changes. Continue run is the app's job (it replays the stored run log), so the flow itself ignores it. A shuffled run is two floors long: Continue from the Logic Bomb's report counts floor 1 as cleared and opens the between floors screen (nothing is banked yet, so a run is banked once, at its end), and descend heals 30% of max HP and builds floor 2 from the run's seed forked with floor:2, so it replays exactly. The tutorial stays one floor long and ends at its Logic Bomb. A tough room fights toughen() of its bug, and bugForFight gives the fight screen that same bug, so the words it shows always match the numbers the fight uses. Rewards and the shop pass the run's floor, so floor 2 offers the floor 2 cards while floor 1 offers stay as they were. startRun builds the run with the perks the action carries, never the save's, so a replay builds the same run whatever the save owns later; the tutorial never takes perks. buyPerk is handled here only between runs (the title, or a run that has ended): mid-run it is refused with a note, and the app refuses it too while a run is saved for Continue, which only the app can see. The Repo is a screen of its own: it opens from the title, from the end of a run (which leaves the finished run behind, since it is banked) or from a bug report's concept link (which keeps the run and comes back to the same report), at a tier when one is named; it never opens in the middle of a room, and opening or closing it changes nothing but the screen, so it is never logged and a reload there resumes where the run was. passRoom is Pass on this room: on a typed screen it clears the whole room (every challenge in it, so all three Hydra heads at once) for moving on with no Bug Bounty, bonuses, proof, card offers or HP lost, and marks the run as having passed a typed room. A passed boss still moves on (between floors on floor 1 of a shuffled run, the run end as won otherwise) but is not a floor cleared, and a tutorial with a pass proves nothing. The reducer never asks whether Python can run here, so a logged pass replays to the same run on any browser; only the typed screen limits the button to a browser that can't run Python. Version 1.8 (stage 5): the proved tiers come from the words-free CHALLENGE_RULES table, so the reducer carries no challenge prompts, hints or answers into the first screen. Version 1.9 (stage 5, Task 7): The Repo opens at any of the seven concept tiers, so a floor 3 report's concept link lands on the tier 7 card. Version 2.0 (stage 5, Task 8): a shuffled run is three floors long. Continue from the Hydra's report counts floor 2 and opens the between floors screen again, and descend goes down one floor at a time, building floor 3 from the run's seed forked with floor:3 the way floor 2 uses floor:2, so floors 1 and 2 replay exactly as before. Only the last floor's boss (the Memory Leak) ends the run won, with three floors cleared; a passed Hydra walks down like a passed Logic Bomb, and a passed Memory Leak ends the run won without counting floor 3. bossPassed tells the between floors screen whether the boss behind it was passed or beaten, which floorsCleared alone can't say once floor 1 may have been passed; it is false everywhere else. Version 2.1 (stage 5, Task 9): the Rubber Duck. The tutorial starts with one free duck and a shuffled run with none, so an old run log replays with the same count. The shop sells ducks (a full desk changes nothing, since the shop shows its own note in place of Buy), and askDuck spends one only on the typed screen after a failed run that isn't a timeout or a blocked import, once per run; it handles counts and flags only, since the Duck's words load with the typed screen, and it never touches the no-hints bonus. Version 2.2 (stage 5, Task 10 fix): askDuck may carry the code the asked-about run was sent with, and the typed fight keeps it beside duckAsked, so a reload that replays the ask shows the same note; an ask with no code, as an older log holds, still spends the duck and shows no note. Version 2.3 (stage 6, Task 1): startRun and startTutorial pass the rules marker they carry to the run, which fixes the full hint's price when it starts (free on Beginner under rules 2), and a hint charges the run's own price and is refused only when the run holds less; a start with no marker, as an older log holds, charges 10, so it replays to the same Bug Bounty. A free full hint still costs the no-hints bonus. Version 2.4 (stage 6, Task 2): walkthroughSeen adds a concept tier to the save's walkthroughsSeen, once and kept sorted, on any screen and without touching the run, since seeing a walkthrough is not a run move; a tier outside 1 to 7, or one already seen, returns the same state, so the save is not written again for nothing. Version 2.5 (stage 6, Task 5): a concept tier is checked against the save's own TOP_TIER, so The Repo, the walkthroughs and the save share one bound. Version 2.6 (stage 6, Task 11): a typed miss that takes the last HP no longer jumps straight to the run end, where the player never saw the round that ended the run. The round stays on screen, lost, with the run's HP at 0 and nothing more to play, hint or pass, and Continue there ends the run lost and banks it, as a card fight's loss does at once. The losing result is logged as it lands, so a reload can't take the miss back: it replays to the same lost round. An older log never holds a typed loss, since the run end clears the log. Version 2.7 (stage 6, Task 11 fix round 1): the count of free ducks the first day starts with is shared with the typed screen, which shows the senior dev's gift note while that duck is still unspent. Version 2.8 (stage 6, Task 11): TUTORIAL_TIERS is exported, so the first day's last bug report names the same tiers the run end proves; the rule itself is unchanged. Version 2.9 (stage 6, Task 11 fix round 1): tiersProvedThisRun gives the tiers the run in hand will add to the save when it ends, the first day's own included on its last report, so the report's concept link and The Repo mid-run can say a card is yours when the run ends rather than how to prove it; it reads the state and changes nothing. Version 3.0 (stage 7): runLost joins the notes, for a run the app ends as the page loads.
 */
import { BUGS, toughen } from '../core/bugs.ts'
import type { AnyBugId, BugDef, BugId } from '../core/bugs.ts'
import type { Card } from '../core/cards.ts'
import { endTurn, playCard, startFight, takeBack } from '../core/fight.ts'
import type { FightState } from '../core/fight.ts'
import { generateFloor, tutorialFloor } from '../core/floor.ts'
import type { Floor, Room } from '../core/floor.ts'
import { buyPerk, isPerkId } from '../core/perks.ts'
import type { PerkId } from '../core/perks.ts'
import { addCard, applyUpgrade, buyCard, buyDuck, removeCard, rewardOffers, tutorialOffers, upgradeCard, upgradeable } from '../core/rewards.ts'
import type { ShopResult } from '../core/rewards.ts'
import { createRng } from '../core/rng.ts'
import type { Rng } from '../core/rng.ts'
import { bankOnEnd, fightReward, healBetweenFloors, newRun, proveTiers, rest } from '../core/run.ts'
import type { FightBonuses, FightKind, RunState } from '../core/run.ts'
import { TOP_TIER } from '../core/save.ts'
import type { SaveData } from '../core/save.ts'
import { applyRound, askDuck, canAskDuck, startTypedFight, typedBonuses, useHint } from '../core/typedFight.ts'
import type { TypedFightState } from '../core/typedFight.ts'
import { CHALLENGE_RULES } from '../challenges/rules.ts'
import type { GameAction } from './actions.ts'

/** Which screen is showing. */
export type Screen = 'title' | 'map' | 'fight' | 'typed' | 'report' | 'reward' | 'shop' | 'rest' | 'betweenFloors' | 'runEnd' | 'repo'

/** Where The Repo is open: the tier card it opened at, if any, and the screen Back returns to. */
export interface RepoView {
  tier: number | null
  from: 'title' | 'report'
}

/** The tutorial's fixed seed, so it plays the same for everyone. */
export const TUTORIAL_SEED = 'first-day'

/** The Rubber Ducks the tutorial gives for free, ready for its first typed room; the typed screen reads it to tell the free duck is still unspent. */
export const TUTORIAL_DUCKS = 1

/** Tiers the tutorial proves when it is finished: 1 basics, 2 decisions, 3 loops. */
export const TUTORIAL_TIERS = [1, 2, 3]

/** Cards drawn each turn; a turn that starts with fewer in the draw pile reshuffles the discard. */
const HAND_SIZE = 5

/** The order the bug report lists bonuses in. */
const BONUS_ORDER: readonly (keyof FightBonuses)[] = ['noHints', 'firstTry', 'fast']

/** No bonuses, for card fights, which never pay them. */
const NO_BONUSES: FightBonuses = { noHints: false, firstTry: false, fast: false }

/** Everything the screens need, in one plain object. */
export interface GameState {
  save: SaveData
  saveFailed: boolean
  screen: Screen
  run: RunState | null
  tutorial: boolean
  floor: Floor | null
  roomId: string | null
  visited: string[]
  fight: FightState | null
  typed: TypedFightState | null
  report: { bugId: AnyBugId; bounty: number; provedTiers: number[]; bonuses: (keyof FightBonuses)[] } | null
  offers: Card[]
  outcome: 'won' | 'lost' | null
  banked: number
  notes: ('reshuffled' | 'notEnoughBounty' | 'runDropped' | 'runLost' | 'perksAfterRun')[]
  repo: RepoView | null
  /** True on the between floors screen when the boss behind it was passed rather than beaten. */
  bossPassed: boolean
}

// Builds the title screen state around a loaded save.
export function initialGame(save: SaveData, saveFailed: boolean): GameState {
  return {
    save,
    saveFailed,
    screen: 'title',
    run: null,
    tutorial: false,
    floor: null,
    roomId: null,
    visited: [],
    fight: null,
    typed: null,
    report: null,
    offers: [],
    outcome: null,
    banked: 0,
    notes: [],
    repo: null,
    bossPassed: false,
  }
}

/** The floors a shuffled run goes down through; beating the last one's boss wins the run. */
const LAST_FLOOR = 3

// Says whether a boss room on this run leads down another floor rather than ending the run: any boss but the last floor's, and never in the tutorial.
function bossLeadsDown(state: GameState): boolean {
  return !state.tutorial && state.run!.floor < LAST_FLOOR
}

// Lists the rooms the map may enter now: the floor's first room before any room, then the rooms ahead of the current one.
export function reachable(state: GameState): string[] {
  if (state.screen !== 'map' || state.floor === null) return []
  if (state.roomId === null) return [state.floor.startId]
  return [...(currentRoom(state)?.next ?? [])]
}

// Finds the room the player is in, if any.
function currentRoom(state: GameState): Room | undefined {
  return state.floor?.rooms.find((r) => r.id === state.roomId)
}

// Gives a room's own random stream, forked from the run's seed by a label.
function roomRng(run: RunState, label: string): Rng {
  return createRng(run.seed).fork(label)
}

// Tells whether a bug id is one of the card fight bugs.
function isCardBug(id: AnyBugId | undefined): id is BugId {
  return id !== undefined && id in BUGS
}

// Gives the bug a card room is fought against: its tougher copy in a tough room, the bug as it is anywhere else.
function roomBug(room: Room, id: BugId): BugDef {
  return room.tough ? toughen(BUGS[id]) : BUGS[id]
}

// Gives the bug the current card fight is against, tougher copy included, so the screen shows the same words and numbers the fight uses; null when no card fight is on.
export function bugForFight(state: GameState): BugDef | null {
  const room = currentRoom(state)
  if (state.fight === null || room === undefined || !isCardBug(room.bugId)) return null
  return roomBug(room, room.bugId)
}

// Says what kind of fight a room is for Bug Bounty: elite and boss pay more, everything else is normal.
function fightKind(room: Room): FightKind {
  if (room.kind === 'elite') return 'elite'
  if (room.kind === 'boss') return 'boss'
  return 'normal'
}

// Lists the concept tiers a room's typed challenges prove, sorted, with no repeats.
function tiersFor(room: Room): number[] {
  const tiers = (room.challengeIds ?? []).map((id) => CHALLENGE_RULES[id].tier)
  return [...new Set(tiers)].sort((a, b) => a - b)
}

// Starts a new run on its floor's map with nothing entered yet.
function beginRun(state: GameState, run: RunState, floor: Floor, tutorial: boolean): GameState {
  return { ...initialGame(state.save, state.saveFailed), screen: 'map', run, floor, tutorial }
}

// Enters a reachable room and opens its screen: a typed round, a card fight, the shop or rest.
function enterRoom(state: GameState, roomId: string): GameState {
  const run = state.run
  if (run === null || !reachable(state).includes(roomId)) return state
  const room = state.floor!.rooms.find((r) => r.id === roomId)!
  const entered: GameState = { ...state, roomId, visited: [...state.visited, roomId], notes: [], report: null, offers: [] }
  const player = { hp: run.hp, maxHp: run.maxHp }
  if ((room.challengeIds ?? []).length > 0) {
    return { ...entered, screen: 'typed', typed: startTypedFight(room, player, 0), fight: null }
  }
  if (isCardBug(room.bugId)) {
    const fight = startFight(roomBug(room, room.bugId), run.deck, player, roomRng(run, `room:${roomId}`))
    return { ...entered, screen: 'fight', fight, typed: null }
  }
  if (room.kind === 'shop') {
    return { ...entered, screen: 'shop', offers: rewardOffers(roomRng(run, `room:${roomId}`), roomId, run.floor) }
  }
  if (room.kind === 'rest') return { ...entered, screen: 'rest' }
  return { ...entered, screen: 'map' }
}

// Ends the run: counts the floor if its boss was beaten (a passed boss is not), proves the tutorial's tiers unless a typed room was passed, banks Bug Bounty and adds it and the proved tiers to the save.
function endRun(state: GameState, outcome: 'won' | 'lost', bossPassed = false): GameState {
  let run = state.run!
  if (outcome === 'won') {
    if (!bossPassed) run = { ...run, floorsCleared: run.floorsCleared + 1 }
    if (state.tutorial && !run.passedTyped) run = proveTiers(run, TUTORIAL_TIERS)
  }
  const banked = bankOnEnd(run)
  const provedTiers = [...new Set([...state.save.provedTiers, ...run.provedTiers])].sort((a, b) => a - b)
  const save: SaveData = { ...state.save, provedTiers, bankedBounty: state.save.bankedBounty + banked, settings: { ...state.save.settings } }
  return { ...state, screen: 'runEnd', run, save, outcome, banked, fight: null, typed: null, offers: [] }
}

// Tells whether a bug report is in view: on its own screen, or behind The Repo opened from its concept link.
function reportInView(state: GameState): boolean {
  return state.report !== null && (state.screen === 'report' || (state.screen === 'repo' && state.repo?.from === 'report'))
}

// Tells whether the bug report in view is the first day's last: its boss is won, and the run end proves the first day's tiers unless a typed room was passed.
export function firstDayEndsHere(state: GameState): boolean {
  return reportInView(state) && state.tutorial && state.run !== null && !state.run.passedTyped && state.roomId === state.floor?.bossId
}

// Returns the tiers the run in hand has proved so far, as its end will add them to the save: the ones its rooms proved (the report in view's included), and on the first day's last report the first day's own; none once the run is over or with no run.
export function tiersProvedThisRun(state: GameState): number[] {
  if (state.run === null || state.screen === 'runEnd') return []
  const reported = reportInView(state) ? state.report!.provedTiers : []
  const firstDay = firstDayEndsHere(state) ? TUTORIAL_TIERS : []
  return [...new Set([...state.run.provedTiers, ...reported, ...firstDay])].sort((a, b) => a - b)
}

// Handles a won room: pays Bug Bounty, proves the room's typed tiers and shows the bug report with the bonuses that paid, or for a tutorial note goes straight back to the map.
function winRoom(state: GameState, bonuses: FightBonuses): GameState {
  const room = currentRoom(state)!
  if (room.bugId === undefined) return { ...state, screen: 'map', typed: null }
  const kind = fightKind(room)
  const bounty = fightReward(kind, bonuses)
  const provedTiers = tiersFor(room)
  const paid = kind === 'normal' ? [] : BONUS_ORDER.filter((name) => bonuses[name])
  const run = proveTiers({ ...state.run!, bounty: state.run!.bounty + bounty }, provedTiers)
  return { ...state, screen: 'report', run, report: { bugId: room.bugId, bounty, provedTiers, bonuses: paid } }
}

// Returns the fight as End turn would leave it, without changing the game; the fight screen plays this turn's log before it sends endTurn.
export function fightAfterTurn(state: GameState): FightState | null {
  if (state.screen !== 'fight' || state.fight?.status !== 'playing' || state.run === null) return null
  return endTurn(state.fight, roomRng(state.run, `room:${state.roomId}:turn:${state.fight.turn}`))
}

// Runs End turn in a card fight, notes a reshuffle, keeps the run's HP in step, and moves on if the fight ended.
function fightEndTurn(state: GameState): GameState {
  const before = state.fight!
  const run = state.run!
  const fight = fightAfterTurn(state)!
  const reshuffled = fight.status === 'playing' && before.draw.length < HAND_SIZE
  const next: GameState = { ...state, fight, run: { ...run, hp: fight.player.hp }, notes: reshuffled ? ['reshuffled'] : [] }
  if (fight.status === 'won') return winRoom(next, NO_BONUSES)
  if (fight.status === 'lost') return endRun(next, 'lost')
  return next
}

// Applies a typed round's result and keeps the run's HP in step; a won room moves on, and a miss that takes the last HP stays on the round with the fight lost until Continue.
function typedResult(state: GameState, action: Extract<GameAction, { type: 'typedResult' }>): GameState {
  const { state: typed } = applyRound(state.typed!, action.result, action.nowMs)
  if (typed === state.typed) return state
  const next: GameState = { ...state, typed, run: { ...state.run!, hp: typed.playerHp }, notes: [] }
  if (typed.status === 'won') return winRoom(next, typedBonuses(typed))
  return next
}

// Opens a hint; the full hint costs the run's own price once (nothing on a new Beginner run) and is refused with a note when the player is short.
function hint(state: GameState, kind: 'syntax' | 'full'): GameState {
  const typed = state.typed!
  const run = state.run!
  if (typed.hints[kind]) return { ...state, notes: [] }
  if (kind === 'syntax') return { ...state, typed: useHint(typed, 'syntax'), notes: [] }
  if (run.bounty < run.fullHintCost) return { ...state, notes: ['notEnoughBounty'] }
  return { ...state, typed: useHint(typed, 'full'), run: { ...run, bounty: run.bounty - run.fullHintCost }, notes: [] }
}

// Spends one Rubber Duck on the typed round's latest failed run and keeps the code it was sent with, if given; anything else (no duck, already asked, no failed run) returns the same state.
function duck(state: GameState, code?: string): GameState {
  const typed = state.typed!
  const run = state.run!
  if (run.ducks <= 0 || !canAskDuck(typed)) return state
  return { ...state, typed: askDuck(typed, code), run: { ...run, ducks: run.ducks - 1 }, notes: [] }
}

// Moves on from the report: a shuffled run's floor 1 or floor 2 boss opens the between floors screen with the floor counted as cleared; the last floor's boss, or the tutorial's, ends the run won; other rooms show their card rewards, or the map if there are none.
function continueFromReport(state: GameState): GameState {
  const room = currentRoom(state)!
  const run = state.run!
  if (room.kind === 'boss' && bossLeadsDown(state)) {
    const cleared = { ...run, floorsCleared: run.floorsCleared + 1 }
    return { ...state, screen: 'betweenFloors', run: cleared, fight: null, typed: null, report: null, offers: [], notes: [], bossPassed: false }
  }
  if (room.kind === 'boss') return endRun(state, 'won')
  const offers = state.tutorial ? tutorialOffers(room.id) : rewardOffers(roomRng(run, `room:${room.id}`), room.id, run.floor)
  const cleared: GameState = { ...state, fight: null, typed: null, report: null, notes: [] }
  if (offers.length === 0) return { ...cleared, screen: 'map' }
  return { ...cleared, screen: 'reward', offers }
}

// Passes the typed room: no pay, proof, offers or HP lost; a passed boss moves on (down a floor, or to the run end on the last floor) without counting its floor, and any other room goes back to the map.
function passRoom(state: GameState): GameState {
  const room = currentRoom(state)!
  const run = { ...state.run!, passedTyped: true }
  const passed: GameState = { ...state, run, fight: null, typed: null, report: null, offers: [], notes: [] }
  if (room.kind !== 'boss') return { ...passed, screen: 'map' }
  if (bossLeadsDown(state)) return { ...passed, screen: 'betweenFloors', bossPassed: true }
  return endRun(passed, 'won', true)
}

// Takes a reward card, a free upgrade of a deck card, or nothing, then returns to the map.
function chooseReward(state: GameState, pick: Extract<GameAction, { type: 'chooseReward' }>['pick']): GameState {
  let run = state.run!
  if (pick !== 'skip' && 'card' in pick) {
    const card = state.offers.find((c) => c.uid === pick.card)
    if (card === undefined) return state
    run = addCard(run, card)
  } else if (pick !== 'skip') {
    if (!upgradeable(run.deck).some((c) => c.uid === pick.upgrade)) return state
    run = applyUpgrade(run, pick.upgrade)
  }
  return { ...state, run, screen: 'map', offers: [], notes: [] }
}

// Buys a card from the shop's stock or a Rubber Duck, upgrades or removes a deck card; a refusal for Bug Bounty adds a note, any other refusal changes nothing.
function shop(state: GameState, buy: Extract<GameAction, { type: 'shop' }>['buy']): GameState {
  const run = state.run!
  let result: ShopResult
  let offers = state.offers
  if ('card' in buy) {
    const card = state.offers.find((c) => c.uid === buy.card)
    if (card === undefined) return state
    result = buyCard(run, card)
    offers = state.offers.filter((c) => c.uid !== buy.card)
  } else if ('upgrade' in buy) {
    result = upgradeCard(run, buy.upgrade)
  } else if ('duck' in buy) {
    result = buyDuck(run)
  } else {
    result = removeCard(run, buy.remove)
  }
  if (!result.ok) return result.reason === 'not_enough_bounty' ? { ...state, notes: ['notEnoughBounty'] } : state
  return { ...state, run: result.run, offers, notes: [] }
}

// Goes down one floor: heals for the walk, builds the next floor from the run's seed forked with floor:<n> (floor:2, then floor:3), and opens its map with no room entered yet.
function descend(state: GameState): GameState {
  const below = (state.run!.floor + 1) as 2 | 3
  const run = healBetweenFloors({ ...state.run!, floor: below })
  const floor = generateFloor(createRng(run.seed).fork(`floor:${below}`), { rooms: 8, floor: below })
  return { ...state, screen: 'map', run, floor, roomId: null, visited: [], fight: null, typed: null, report: null, offers: [], notes: [], bossPassed: false }
}

// Buys a perk between runs: a run still on the go refuses with a note, a short bank adds the short note, an owned or unknown perk changes nothing.
function perk(state: GameState, id: PerkId): GameState {
  if (!isPerkId(id)) return state
  const result = buyPerk(state.save, id, state.run !== null && state.screen !== 'runEnd')
  if (result.ok) return { ...state, save: result.save, notes: [] }
  if (result.reason === 'owned') return state
  return { ...state, notes: [result.reason === 'run_in_progress' ? 'perksAfterRun' : 'notEnoughBounty'] }
}

// Keeps a tier (one The Repo is asked to open at, or a walkthrough seen) only when it is one of the seven concept tiers.
function conceptTier(tier: number | undefined): number | null {
  return tier !== undefined && Number.isInteger(tier) && tier >= 1 && tier <= TOP_TIER ? tier : null
}

// Opens The Repo: from the title, from the end of a run (leaving the banked run behind, so Back goes to the title), or from a bug report (keeping the run, so Back returns to it).
function openRepo(state: GameState, tier: number | undefined): GameState {
  const at = conceptTier(tier)
  if (state.screen === 'title' || state.screen === 'report') {
    return { ...state, screen: 'repo', repo: { tier: at, from: state.screen }, notes: [] }
  }
  if (state.screen === 'runEnd') return { ...initialGame(state.save, state.saveFailed), screen: 'repo', repo: { tier: at, from: 'title' } }
  return state
}

// Closes The Repo and goes back to the screen it was opened from.
function closeRepo(state: GameState): GameState {
  if (state.screen !== 'repo' || state.repo === null) return state
  return { ...state, screen: state.repo.from, repo: null, notes: [] }
}

// Remembers in the save that a concept tier's walkthrough has shown, keeping the list sorted; a tier outside 1 to 7 or one already seen changes nothing.
function walkthroughSeen(state: GameState, tier: number): GameState {
  const at = conceptTier(tier)
  if (at === null || state.save.walkthroughsSeen.includes(at)) return state
  const walkthroughsSeen = [...state.save.walkthroughsSeen, at].sort((a, b) => a - b)
  return { ...state, save: { ...state.save, walkthroughsSeen } }
}

// Answers Continue on each screen that has one, a lost typed round's ending the run; anywhere else it does nothing.
function continueOn(state: GameState): GameState {
  if (state.screen === 'report') return continueFromReport(state)
  if (state.screen === 'typed' && state.typed?.status === 'lost') return endRun(state, 'lost')
  if (state.screen === 'runEnd') return initialGame(state.save, state.saveFailed)
  if (state.screen === 'shop' || state.screen === 'rest') return { ...state, screen: 'map', offers: [], notes: [] }
  return state
}

// The game flow: returns the state after an action, or the same state when the action does not fit the current screen.
export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'startTutorial':
      return state.screen === 'title' ? beginRun(state, { ...newRun(TUTORIAL_SEED, 'beginner', [], action.rules), ducks: TUTORIAL_DUCKS }, tutorialFloor(), true) : state
    case 'startRun': {
      if (state.screen !== 'title') return state
      const run = newRun(action.seed, action.difficulty, action.perks ?? [], action.rules)
      return beginRun(state, run, generateFloor(createRng(action.seed).fork('floor'), { rooms: 8 }), false)
    }
    case 'enterRoom':
      return enterRoom(state, action.roomId)
    case 'playCard': {
      if (state.screen !== 'fight' || state.fight === null) return state
      const result = playCard(state.fight, action.uid)
      return result.ok ? { ...state, fight: result.state, notes: [] } : state
    }
    case 'takeBack': {
      if (state.screen !== 'fight' || state.fight === null) return state
      const fight = takeBack(state.fight, action.uid)
      return fight === state.fight ? state : { ...state, fight, notes: [] }
    }
    case 'endTurn':
      return state.screen === 'fight' && state.fight?.status === 'playing' ? fightEndTurn(state) : state
    case 'typedStart':
      if (state.screen !== 'typed' || state.typed === null) return state
      return { ...state, typed: { ...state.typed, challengeStartedAt: action.nowMs } }
    case 'typedResult':
      return state.screen === 'typed' && state.typed !== null ? typedResult(state, action) : state
    case 'useHint':
      return state.screen === 'typed' && state.typed?.status === 'playing' ? hint(state, action.kind) : state
    case 'askDuck':
      return state.screen === 'typed' && state.typed !== null && state.run !== null ? duck(state, action.code) : state
    case 'passRoom':
      return state.screen === 'typed' && state.typed?.status === 'playing' ? passRoom(state) : state
    case 'continue':
      return continueOn(state)
    case 'chooseReward':
      return state.screen === 'reward' ? chooseReward(state, action.pick) : state
    case 'shop':
      return state.screen === 'shop' ? shop(state, action.buy) : state
    case 'rest':
      return state.screen === 'rest' ? { ...state, run: rest(state.run!), screen: 'map', notes: [] } : state
    case 'descend':
      return state.screen === 'betweenFloors' && state.run !== null && state.run.floor < LAST_FLOOR ? descend(state) : state
    case 'toTitle':
      return initialGame(state.save, state.saveFailed)
    case 'settings':
      return { ...state, save: { ...state.save, settings: { ...state.save.settings, ...action.patch } } }
    case 'saveResult':
      return { ...state, saveFailed: !action.ok }
    case 'continueRun':
      return state
    case 'buyPerk':
      return perk(state, action.perk)
    case 'openRepo':
      return openRepo(state, action.tier)
    case 'closeRepo':
      return closeRepo(state)
    case 'walkthroughSeen':
      return walkthroughSeen(state, action.tier)
  }
}
