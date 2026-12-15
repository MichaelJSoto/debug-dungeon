/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: Top-level React component for Debug Dungeon: the game provider around the screens.
 * Decision: Storage is passed in so tests can hand the app a fake or a broken storage; the page itself uses the browser's localStorage, or none if the browser refuses it.
 */
import { GameProvider } from './app/GameProvider.tsx'
import { Screens } from './app/Screens.tsx'
import { browserStorage } from './app/browser.ts'
import { mountArena } from './arena/mountArena.ts'
import type { ArenaHandle } from './arena/types.ts'
import type { GameState } from './game/flow.ts'

/** What the app can be given: the storage, a state to start from (tests), and the arena to mount (tests pass a fake). */
interface AppProps {
  storage?: Storage | null
  initial?: GameState
  arena?: (el: HTMLElement) => Promise<ArenaHandle>
}

// Renders the whole game with the given storage, defaulting to the browser's, and the real Phaser arena.
function App({ storage = browserStorage(), initial, arena = mountArena }: AppProps) {
  return (
    <GameProvider storage={storage} initial={initial}>
      <Screens arena={arena} />
    </GameProvider>
  )
}

export default App
