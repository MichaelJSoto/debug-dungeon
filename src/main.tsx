/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Browser entry point that applies the player's saved look and mounts the React app.
 * Decision: Settings are applied before the first render so the page never flashes the wrong theme or text size; StrictMode stays on so React flags unsafe patterns during development.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { loadSave } from './core/save.ts'
import { applySettings } from './ui/applySettings.ts'
import './ui/fonts.ts'
import './ui/global.css'

// Gets browser storage, or null when the browser refuses it (private modes can throw here).
function browserStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

const { data } = loadSave(browserStorage())
applySettings(document.documentElement, data.settings, window.matchMedia('(prefers-reduced-motion: reduce)').matches)

// Mount the app into the #root element from index.html.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
