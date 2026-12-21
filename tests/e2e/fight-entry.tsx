/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Script for the fight test page: starts the tutorial, walks into the moth room and mounts the app there. Adding ?theme=afterHours opens it in the after hours colors.
 * Decision: The game flow builds the fight exactly as a player's tap would, and the real arena is mounted, so the test sees the real Phaser load under the site's Content Security Policy. Version 1.1 (stage 6, Task 5): runs start with RULES_VERSION, as the title starts them, so the page plays by today's rules.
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

const save = structuredClone(DEFAULT_SAVE)
if (new URLSearchParams(location.search).get('theme') === 'afterHours') save.settings.theme = 'afterHours'
let state = initialGame(save, false)
state = gameReducer(state, { type: 'startTutorial', rules: RULES_VERSION })
state = gameReducer(state, { type: 'enterRoom', roomId: 'tut-moth' })
applySettings(document.documentElement, state.save.settings, systemReducedMotion())

// Mounts the app on the moth fight.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App storage={browserStorage()} initial={state} />
  </StrictMode>,
)
