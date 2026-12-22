/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.3
 * Intent: Script for the typed round test page: starts the tutorial, stands the player in the first senior dev note and mounts the app there. Adding ?theme=afterHours opens it in the after hours colors, and ?contrast=high in high contrast, and ?scale=1.5 at the largest text size.
 * Decision: The tutorial room is built the same way the game flow builds a typed room, and the app mounts with its default runner and editor, so the test boots real Pyodide in a worker and types into real CodeMirror under the site's Content Security Policy. Version 1.1 (stage 5, Task 10): high contrast joins the looks, so the Rubber Duck's note is checked by axe in all three. Version 1.2 (stage 6, Task 5): the first day starts with RULES_VERSION, as the title starts it, so the page shows the full hint at today's price. Version 1.3 (stage 6, Task 11): ?scale=1.5 opens it at the largest text size, for the check that a failed run's error comes into view on a small phone.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '../../src/App.tsx'
import { browserStorage, systemReducedMotion } from '../../src/app/browser.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { startTypedFight } from '../../src/core/typedFight.ts'
import { RULES_VERSION } from '../../src/game/actions.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import { applySettings } from '../../src/ui/applySettings.ts'
import '../../src/ui/fonts.ts'
import '../../src/ui/global.css'
import '../../src/ui/components.css'
import '../../src/screens/fight/fight.css'
import '../../src/screens/typed/typed.css'

const save = structuredClone(DEFAULT_SAVE)
const params = new URLSearchParams(location.search)
if (params.get('theme') === 'afterHours') save.settings.theme = 'afterHours'
if (params.get('contrast') === 'high') save.settings.highContrast = true
if (params.get('scale') === '1.5') save.settings.textScale = 1.5
let state = gameReducer(initialGame(save, false), { type: 'startTutorial', rules: RULES_VERSION })
const room = state.floor!.rooms.find((r) => r.id === 'tut-t1')!
const typed = startTypedFight(room, { hp: state.run!.hp, maxHp: state.run!.maxHp }, 0)
state = { ...state, screen: 'typed', roomId: room.id, visited: [...state.visited, room.id], typed }
applySettings(document.documentElement, state.save.settings, systemReducedMotion())

// Mounts the app on the senior dev's first note.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App storage={browserStorage()} initial={state} />
  </StrictMode>,
)
