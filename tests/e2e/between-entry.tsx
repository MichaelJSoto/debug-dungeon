/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: Script for the between rooms test page: starts a fixed-seed run and stands the player on the screen named by ?screen= (report, reward, shop, rest, betweenFloors, runEnd or repo). ?bounty= and ?hp= set those numbers, ?won ends the run won, ?theme=afterHours picks the after hours colors, ?contrast=high high contrast and ?scale=1.5 the largest text size. For The Repo, ?proved= (a comma list of tiers), ?bank= and ?perks= (a comma list of perk ids) set the save, and ?from=report opens it from a bug report, so a run is on the go and Buy is off.
 * Decision: Each screen is reached from the real game flow with only the numbers under test set by hand, the same way the screen tests do it, so every device sees the same state and screenshots can be compared.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '../../src/App.tsx'
import { browserStorage, systemReducedMotion } from '../../src/app/browser.ts'
import { cleanPerks } from '../../src/core/perks.ts'
import { rewardOffers } from '../../src/core/rewards.ts'
import { createRng } from '../../src/core/rng.ts'
import { bankOnEnd } from '../../src/core/run.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import { applySettings } from '../../src/ui/applySettings.ts'
import '../../src/ui/fonts.ts'
import '../../src/ui/global.css'
import '../../src/ui/components.css'
import '../../src/screens/fight/fight.css'
import '../../src/screens/map/map.css'
import '../../src/screens/between/between.css'

const params = new URLSearchParams(location.search)
const save = structuredClone(DEFAULT_SAVE)
if (params.get('theme') === 'afterHours') save.settings.theme = 'afterHours'
if (params.get('scale') === '1.5') save.settings.textScale = 1.5
if (params.get('contrast') === 'high') save.settings.highContrast = true
if (params.has('proved')) save.provedTiers = (params.get('proved') ?? '').split(',').map(Number).filter((t) => t >= 1 && t <= 6)
if (params.has('bank')) save.bankedBounty = Number(params.get('bank'))
if (params.has('perks')) save.perks = cleanPerks((params.get('perks') ?? '').split(','))
const bounty = Number(params.get('bounty') ?? 45)
const hp = Number(params.get('hp') ?? 20)

// Builds the state for the screen the page was asked for.
function stateFor(screen: string | null): GameState {
  if (screen === 'repo' && params.get('from') !== 'report') return gameReducer(initialGame(save, false), { type: 'openRepo' })
  if (screen === 'repo') return gameReducer(stateFor('report'), { type: 'openRepo' })
  const base = gameReducer(initialGame(save, false), { type: 'startRun', seed: 'between-e2e', difficulty: 'student' })
  const run = { ...base.run!, bounty, hp }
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
