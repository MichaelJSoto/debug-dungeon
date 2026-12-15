/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.5
 * Intent: Top-level React component for Debug Dungeon: the update check, the game provider and the Python runner around the screens.
 * Decision: Storage is passed in so tests can hand the app a fake or a broken storage; the page itself uses the browser's localStorage, or none if the browser refuses it. The runner factory and the editor kind are passed in the same way, so screen tests can use a fake runner and the plain text box; the fetcher for the version check is passed in too, so tests can play a site with a newer version or no connection. Whether the browser can run Python is read once from the page, and tests can set it.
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
import { UpdateProvider } from './app/useUpdateCheck.ts'
import { BUILD_VERSION } from './app/version.ts'
import type { Fetcher } from './app/version.ts'
import { browserSupport } from './app/support.ts'
import type { SupportEnv } from './app/support.ts'

/** What the app can be given: the storage, a state to start from (tests), the arena to mount and the Python runner to make (tests pass fakes), the editor kind, the fetcher for the version check, and whether Python can run here. */
interface AppProps {
  storage?: Storage | null
  initial?: GameState
  arena?: (el: HTMLElement) => Promise<ArenaHandle>
  runner?: RunnerFactory
  editor?: EditorKind
  fetcher?: Fetcher
  python?: boolean
}

// Fetches through the browser, bound so it is never called on the wrong object.
const browserFetch: Fetcher = (url, init) => fetch(url, init)

// Renders the whole game with the given storage (the browser's by default), the real Phaser arena, the real Python runner (when the browser can run it) and CodeMirror.
function App({ storage = browserStorage(), initial, arena = mountArena, runner = realRunner, editor = 'codemirror', fetcher = browserFetch, python = browserSupport(globalThis as SupportEnv).python }: AppProps) {
  return (
    <UpdateProvider fetcher={fetcher} current={BUILD_VERSION}>
      <GameProvider storage={storage} initial={initial}>
        <RunnerProvider create={runner} supported={python}>
          <EditorKindContext.Provider value={editor}>
            <Screens arena={arena} />
          </EditorKindContext.Provider>
        </RunnerProvider>
      </GameProvider>
    </UpdateProvider>
  )
}

export default App
