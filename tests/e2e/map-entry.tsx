/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Script for the map test page: starts a run with a fixed seed and stands the player on the map just after the first fight, so two rooms are open. Adding ?tutorial opens the tutorial's map instead, ?theme=afterHours the after hours colors, and ?scale=1.5 the largest text size.
 * Decision: The run starts through the real game flow and a fixed seed, so every device sees the same floor and screenshots can be compared. Version 1.1 (stage 6, Task 5): runs start with RULES_VERSION, as the title starts them, so the page plays by today's rules.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '../../src/App.tsx'
import { browserStorage, systemReducedMotion } from '../../src/app/browser.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { RULES_VERSION } from '../../src/game/actions.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import { applySettings } from '../../src/ui/applySettings.ts'
import '../../src/ui/fonts.ts'
import '../../src/ui/global.css'
import '../../src/ui/components.css'
import '../../src/screens/fight/fight.css'
import '../../src/screens/map/map.css'

const params = new URLSearchParams(location.search)
const save = structuredClone(DEFAULT_SAVE)
if (params.get('theme') === 'afterHours') save.settings.theme = 'afterHours'
if (params.get('scale') === '1.5') save.settings.textScale = 1.5
let state = initialGame(save, false)
if (params.has('tutorial')) {
  state = gameReducer(state, { type: 'startTutorial', rules: RULES_VERSION })
} else {
  state = gameReducer(state, { type: 'startRun', seed: 'map-e2e', difficulty: 'student', rules: RULES_VERSION })
  state = { ...state, roomId: 'start', visited: ['start'] }
}
applySettings(document.documentElement, state.save.settings, systemReducedMotion())

// Mounts the app on the floor map.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App storage={browserStorage()} initial={state} />
  </StrictMode>,
)
