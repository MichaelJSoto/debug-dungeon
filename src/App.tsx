/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: Top-level React component for Debug Dungeon: the game provider and the Python runner around the screens.
 * Decision: Storage is passed in so tests can hand the app a fake or a broken storage; the page itself uses the browser's localStorage, or none if the browser refuses it. The runner factory and the editor kind are passed in the same way, so screen tests can use a fake runner and the plain text box.
 */
import { GameProvider } from './app/GameProvider.tsx'
import { Screens } from './app/Screens.tsx'
import { browserStorage } from './app/browser.ts'
import { RunnerProvider, realRunner } from './app/RunnerProvider.tsx'
import type { RunnerFactory } from './app/RunnerProvider.tsx'
import { EditorKindContext } from './screens/typed/CodeEditor.tsx'
import type { EditorKind } from './screens/typed/CodeEditor.tsx'
import { mountArena } from './arena/mountArena.ts'
import type { ArenaHandle } from './arena/types.ts'
import type { GameState } from './game/flow.ts'

/** What the app can be given: the storage, a state to start from (tests), the arena to mount and the Python runner to make (tests pass fakes), and the editor kind. */
interface AppProps {
  storage?: Storage | null
  initial?: GameState
  arena?: (el: HTMLElement) => Promise<ArenaHandle>
  runner?: RunnerFactory
  editor?: EditorKind
}

// Renders the whole game with the given storage (the browser's by default), the real Phaser arena, the real Python runner and CodeMirror.
function App({ storage = browserStorage(), initial, arena = mountArena, runner = realRunner, editor = 'codemirror' }: AppProps) {
  return (
    <GameProvider storage={storage} initial={initial}>
      <RunnerProvider create={runner}>
        <EditorKindContext.Provider value={editor}>
          <Screens arena={arena} />
        </EditorKindContext.Provider>
      </RunnerProvider>
    </GameProvider>
  )
}

export default App
