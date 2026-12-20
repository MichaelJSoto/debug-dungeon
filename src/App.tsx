/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.7
 * Intent: Top-level React component for Debug Dungeon: the update check, the game provider, the sound and the Python runner around the screens.
 * Decision: Storage is passed in so tests can hand the app a fake or a broken storage; the page itself uses the browser's localStorage, or none if the browser refuses it. The runner factory and the editor kind are passed in the same way, so screen tests can use a fake runner and the plain text box; the fetcher for the version check is passed in too, so tests can play a site with a newer version or no connection. Whether the browser can run Python is read once from the page, and tests can set it. The sound loader is passed in too, so tests can hand in a fake player; it sits inside the game provider because it reads the sound settings. Version 1.7: once the title has painted, the app starts fetching the game screens in the background (prefetchScreens waits for the browser to be idle), so the first screen stays small and a player rarely waits for a screen.
 */
import { useEffect } from 'react'
import { GameProvider } from './app/GameProvider.tsx'
import { Screens } from './app/Screens.tsx'
import { browserStorage } from './app/browser.ts'
import { RunnerProvider, realRunner } from './app/RunnerProvider.tsx'
import { SoundProvider } from './app/SoundProvider.tsx'
import type { LoadSound } from './app/SoundProvider.tsx'
import type { RunnerFactory } from './app/RunnerProvider.tsx'
import { EditorKindContext } from './screens/typed/CodeEditor.tsx'
import type { EditorKind } from './screens/typed/CodeEditor.tsx'
import { mountArena } from './arena/mountArena.ts'
import type { ArenaHandle } from './arena/types.ts'
import type { GameState } from './game/flow.ts'
import { UpdateProvider } from './app/useUpdateCheck.ts'
import { BUILD_VERSION } from './app/version.ts'
import { prefetchScreens } from './app/prefetchScreens.ts'
import type { Fetcher } from './app/version.ts'
import { browserSupport } from './app/support.ts'
import type { SupportEnv } from './app/support.ts'

/** What the app can be given: the storage, a state to start from (tests), the arena to mount and the Python runner to make (tests pass fakes), the editor kind, the fetcher for the version check, whether Python can run here, and the sound loader. */
interface AppProps {
  storage?: Storage | null
  initial?: GameState
  arena?: (el: HTMLElement) => Promise<ArenaHandle>
  runner?: RunnerFactory
  editor?: EditorKind
  fetcher?: Fetcher
  python?: boolean
  sound?: LoadSound
}

// Fetches through the browser, bound so it is never called on the wrong object.
const browserFetch: Fetcher = (url, init) => fetch(url, init)

// Renders the whole game with the given storage (the browser's by default), the real Phaser arena, the real Python runner (when the browser can run it), CodeMirror and the real sound.
function App({ storage = browserStorage(), initial, arena = mountArena, runner = realRunner, editor = 'codemirror', fetcher = browserFetch, python = browserSupport(globalThis as SupportEnv).python, sound }: AppProps) {
  // Starts the background fetch of the game screens once the title has painted; it waits for idle time itself.
  useEffect(() => {
    void prefetchScreens()
  }, [])
  return (
    <UpdateProvider fetcher={fetcher} current={BUILD_VERSION}>
      <GameProvider storage={storage} initial={initial}>
        <SoundProvider load={sound}>
          <RunnerProvider create={runner} supported={python}>
            <EditorKindContext.Provider value={editor}>
              <Screens arena={arena} />
            </EditorKindContext.Provider>
          </RunnerProvider>
        </SoundProvider>
      </GameProvider>
    </UpdateProvider>
  )
}

export default App
