/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.2
 * Intent: Script for the fight test page: starts the tutorial, walks into the moth room and mounts the app there. Adding ?theme=afterHours opens it in the after hours colors, ?scale=1.5 the largest text size, and ?linter a seeded run with the Linter perk standing in its first fight, where the bug's header is tallest and the arena smallest.
 * Decision: The game flow builds the fight exactly as a player's tap would, and the real arena is mounted, so the test sees the real Phaser load under the site's Content Security Policy. Version 1.1 (stage 6, Task 5): runs start with RULES_VERSION, as the title starts them, so the page plays by today's rules. Version 1.2 (stage 6, Task 8): every arena the page mounts is kept in window.fightArenas, so the spec can send the real fight's arena one playback step (such as UnboundLocalError) and measure where it floats at the real layout; StrictMode mounts the arena twice and throws the first away, so the list keeps both and a step sent to the gone one does nothing.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '../../src/App.tsx'
import { browserStorage, systemReducedMotion } from '../../src/app/browser.ts'
import { mountArena } from '../../src/arena/mountArena.ts'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { RULES_VERSION } from '../../src/game/actions.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import { applySettings } from '../../src/ui/applySettings.ts'
import '../../src/ui/fonts.ts'
import '../../src/ui/global.css'
import '../../src/ui/components.css'
import '../../src/screens/fight/fight.css'

declare global {
  interface Window {
    fightArenas: ArenaHandle[]
  }
}

const params = new URLSearchParams(location.search)
const save = structuredClone(DEFAULT_SAVE)
if (params.get('theme') === 'afterHours') save.settings.theme = 'afterHours'
if (params.get('scale') === '1.5') save.settings.textScale = 1.5
let state = initialGame(save, false)
if (params.has('linter')) {
  state = gameReducer(state, { type: 'startRun', seed: 'e2e-screens', difficulty: 'student', perks: ['linter'], rules: RULES_VERSION })
  state = gameReducer(state, { type: 'enterRoom', roomId: 'start' })
} else {
  state = gameReducer(state, { type: 'startTutorial', rules: RULES_VERSION })
  state = gameReducer(state, { type: 'enterRoom', roomId: 'tut-moth' })
}
applySettings(document.documentElement, state.save.settings, systemReducedMotion())

window.fightArenas = []

// Mounts the real arena as the app would, and keeps its handle for the spec.
async function keptArena(el: HTMLElement): Promise<ArenaHandle> {
  const handle = await mountArena(el)
  window.fightArenas.push(handle)
  return handle
}

// Mounts the app on the fight.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App storage={browserStorage()} initial={state} arena={keptArena} />
  </StrictMode>,
)
