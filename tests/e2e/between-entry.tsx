/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.7
 * Intent: Script for the between rooms test page: starts a fixed-seed run and stands the player on the screen named by ?screen= (report, reward, shop, rest, betweenFloors, runEnd, repo, fight or typed). For a fight, ?bug= names the card bug (the Stack Overflow Ogre unless named) and ?plates= the plates already on the player; for a typed round, ?bug= names a floor 3 typed bug or the Spaghetti Code Hydra (the Memory Leak unless named), whose room asks for its own challenges, and ?misses= how many misses the fight has had (the Memory Leak's water rises with them). For the walk down, ?floor=2 stands after the Hydra, above floor 3. ?bounty=, ?hp= and ?ducks= set those numbers, ?won ends the run won, ?difficulty=beginner starts a Beginner run in place of Student, ?theme=afterHours picks the after hours colors, ?contrast=high high contrast and ?scale=1.5 the largest text size. For The Repo, ?proved= (a comma list of tiers), ?bank= and ?perks= (a comma list of perk ids) set the save, and ?from=report opens it from a bug report, so a run is on the go and Buy is off.
 * Decision: Each screen is reached from the real game flow with only the numbers under test set by hand, the same way the screen tests do it, so every device sees the same state and screenshots can be compared. Version 1.4 (stage 5, Task 7): floor 3's screens can be checked before a run can reach floor 3: a card fight against any card bug with plates already on the player, standing in the first room as that bug, and a typed round against a floor 3 typed bug, standing in the boss room with that bug's challenges, both built with the same fight starters the game flow uses; tiers up to 7 can be proved for The Repo. Version 1.5 (stage 5, Task 8): the walk down after the Hydra opens with ?floor=2, through the real flow's descend from floor 1 so the run stands on floor 2 with both floors counted; a typed round can start with misses already counted, so the risen water line and its words are measured and screenshotted. Version 1.6 (stage 5, Task 10): ?ducks= sets the Rubber Ducks the run carries, so the shop's duck row is checked with Buy and with a full desk. Version 1.7 (stage 6, Task 5): the run starts with RULES_VERSION, as the title starts it, and ?difficulty=beginner starts it on Beginner, so a typed round can open with the senior dev's walkthrough; the Hydra joins the typed bugs, since its first head is the first tier 4 round a run meets in a boss room, and ?proved= sets the save's proved tiers for a typed round too, so the walkthrough it opens is the round's own (Lists) rather than Basics.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '../../src/App.tsx'
import { browserStorage, systemReducedMotion } from '../../src/app/browser.ts'
import { BUGS } from '../../src/core/bugs.ts'
import type { AnyBugId, BugId } from '../../src/core/bugs.ts'
import { startFight } from '../../src/core/fight.ts'
import { cleanPerks } from '../../src/core/perks.ts'
import { rewardOffers } from '../../src/core/rewards.ts'
import { createRng } from '../../src/core/rng.ts'
import { bankOnEnd } from '../../src/core/run.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { startTypedFight } from '../../src/core/typedFight.ts'
import { RULES_VERSION } from '../../src/game/actions.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import { applySettings } from '../../src/ui/applySettings.ts'
import '../../src/ui/fonts.ts'
import '../../src/ui/global.css'
import '../../src/ui/components.css'
import '../../src/screens/fight/fight.css'
import '../../src/screens/map/map.css'
import '../../src/screens/between/between.css'
import '../../src/screens/typed/typed.css'

const params = new URLSearchParams(location.search)
const save = structuredClone(DEFAULT_SAVE)
if (params.get('theme') === 'afterHours') save.settings.theme = 'afterHours'
if (params.get('scale') === '1.5') save.settings.textScale = 1.5
if (params.get('contrast') === 'high') save.settings.highContrast = true
if (params.has('proved')) save.provedTiers = (params.get('proved') ?? '').split(',').map(Number).filter((t) => t >= 1 && t <= 7)
if (params.has('bank')) save.bankedBounty = Number(params.get('bank'))
if (params.has('perks')) save.perks = cleanPerks((params.get('perks') ?? '').split(','))
const bounty = Number(params.get('bounty') ?? 45)
const hp = Number(params.get('hp') ?? 20)
const ducks = Number(params.get('ducks') ?? 0)
const difficulty = params.get('difficulty') === 'beginner' ? 'beginner' : 'student'

/** The typed bugs this page can open a typed round with (the Hydra and floor 3's), and the challenges each one's room asks for. */
const TYPED_ROOMS: Partial<Record<AnyBugId, string[]>> = {
  spaghettiHydra: ['hydra-1', 'hydra-2', 'hydra-3'],
  recursionWraith: ['wraith-copies'],
  boilerplateGolem: ['golem-parts'],
  danglingFileGhost: ['ghost-lines'],
  memoryLeak: ['leak-1', 'leak-2', 'leak-3'],
}

// Builds the state for the screen the page was asked for.
function stateFor(screen: string | null): GameState {
  if (screen === 'repo' && params.get('from') !== 'report') return gameReducer(initialGame(save, false), { type: 'openRepo' })
  if (screen === 'repo') return gameReducer(stateFor('report'), { type: 'openRepo' })
  const base = gameReducer(initialGame(save, false), { type: 'startRun', seed: 'between-e2e', difficulty, rules: RULES_VERSION })
  const run = { ...base.run!, bounty, hp, ducks }
  if (screen === 'report' || screen === 'reward') {
    const s = gameReducer(base, { type: 'enterRoom', roomId: 'start' })
    const bugId = s.floor!.rooms.find((r) => r.id === 'start')!.bugId!
    const report = { ...s, screen: 'report' as const, fight: null, run, report: { bugId, bounty: 20, provedTiers: [1], bonuses: ['noHints' as const, 'firstTry' as const] } }
    return screen === 'report' ? report : gameReducer(report, { type: 'continue' })
  }
  if (screen === 'shop' || screen === 'rest') {
    const room = base.floor!.rooms.find((r) => r.kind === screen)!
    const offers = screen === 'shop' ? rewardOffers(createRng('shop'), room.id) : base.offers
    return { ...base, screen, roomId: room.id, visited: ['start', room.id], offers, run }
  }
  if (screen === 'fight') {
    const bugId = (params.get('bug') ?? 'stackOverflowOgre') as BugId
    const s = gameReducer(base, { type: 'enterRoom', roomId: 'start' })
    const fight = startFight(BUGS[bugId], s.run!.deck, { hp: run.hp, maxHp: run.maxHp }, createRng('fight-e2e'))
    fight.player.plates = Number(params.get('plates') ?? 0)
    const rooms = s.floor!.rooms.map((r) => (r.id === 'start' ? { ...r, bugId, tough: false } : r))
    return { ...s, floor: { ...s.floor!, rooms }, run, fight }
  }
  if (screen === 'typed') {
    const bugId = (params.get('bug') ?? 'memoryLeak') as AnyBugId
    const boss = { ...base.floor!.rooms.find((r) => r.id === base.floor!.bossId)!, bugId, challengeIds: TYPED_ROOMS[bugId] }
    const rooms = base.floor!.rooms.map((r) => (r.id === boss.id ? boss : r))
    const typed = { ...startTypedFight(boss, { hp: run.hp, maxHp: run.maxHp }, 0), misses: Number(params.get('misses') ?? 0) }
    return { ...base, screen: 'typed', floor: { ...base.floor!, rooms }, roomId: boss.id, visited: ['start', boss.id], run, typed }
  }
  if (screen === 'betweenFloors' && params.get('floor') === '2') {
    const down = gameReducer({ ...base, screen: 'betweenFloors' as const }, { type: 'descend' })
    const visited = ['f2-start', 'f2-r1a', 'f2-r2a', 'f2-r3a', 'f2-boss']
    return { ...down, screen: 'betweenFloors' as const, roomId: 'f2-boss', visited, run: { ...down.run!, bounty, hp, floorsCleared: 2 } }
  }
  if (screen === 'betweenFloors') {
    return { ...base, screen: 'betweenFloors' as const, roomId: 'boss', visited: ['start', 'r1a', 'r2a', 'r3a', 'boss'], run: { ...run, floorsCleared: 1 } }
  }
  const ended = { ...run, hp: params.has('won') ? hp : 0, floorsCleared: params.has('won') ? 1 : 0, provedTiers: [2, 3] }
  const banked = bankOnEnd(ended)
  return { ...base, screen: 'runEnd', run: ended, outcome: params.has('won') ? 'won' : 'lost', banked, save: { ...base.save, bankedBounty: banked } }
}

const state = stateFor(params.get('screen'))
applySettings(document.documentElement, state.save.settings, systemReducedMotion())

// Mounts the app on the chosen screen.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App storage={browserStorage()} initial={state} />
  </StrictMode>,
)
