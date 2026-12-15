/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Top-level React component for Debug Dungeon: the game provider around the screens.
 * Decision: Storage is passed in so tests can hand the app a fake or a broken storage; the page itself uses the browser's localStorage, or none if the browser refuses it.
 */
import { GameProvider } from './app/GameProvider.tsx'
import { Screens } from './app/Screens.tsx'
import { browserStorage } from './app/browser.ts'

// Renders the whole game with the given storage, defaulting to the browser's.
function App({ storage = browserStorage() }: { storage?: Storage | null }) {
  return (
    <GameProvider storage={storage}>
      <Screens />
    </GameProvider>
  )
}

export default App
