/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.7
 * Intent: Browser entry point that applies the player's saved look and mounts the React app.
 * Decision: Settings are applied before the first render so the page never flashes the wrong theme or text size; StrictMode stays on so React flags unsafe patterns during development. The browser helpers live in app/browser.ts so the app and this entry share them. Screen styles are imported here with the shared ones so the first paint is already styled. A test build can open any screen from the address through testStart; the game players get never reads it.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { loadSave } from './core/save.ts'
import { applySettings } from './ui/applySettings.ts'
import { browserStorage, systemReducedMotion } from './app/browser.ts'
import { testStart } from './app/testStart.ts'
import './ui/fonts.ts'
import './ui/global.css'
import './ui/components.css'
import './screens/fight/fight.css'
import './screens/typed/typed.css'
import './screens/map/map.css'
import './screens/between/between.css'

const { data } = loadSave(browserStorage())
// Only a test build reads the address, so this line is removed from the game players get.
const start = import.meta.env.MODE === 'test' ? testStart(location.search, import.meta.env.MODE, data) : undefined
applySettings(document.documentElement, (start?.save ?? data).settings, systemReducedMotion())

// Mount the app into the #root element from index.html.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App initial={start} />
  </StrictMode>,
)
