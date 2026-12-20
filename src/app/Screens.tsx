/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.9
 * Intent: Shows the screen the game flow is on, the save-failed note when the browser would not keep progress, the new version note when one is online, and the live region; moves focus to each new screen's heading.
 * Decision: Moving focus to the heading on every screen change tells keyboard and screen reader users where they are, the way a page load would; a screen opened at a part of itself (The Repo at a tier's card) marks that part with data-focus-first and focus goes there instead. Every screen in the game flow has its own component. While the new version note shows, its Reload takes the accent and the screen's own accent steps down to plain. The Repo is loaded with React.lazy so its screen and words stay out of the first screen's download; its stand-in has the same heading, so focus lands there at once, and a failed load keeps a way back and asks whether a newer version is online. Version 1.8 (stage 5): every screen past the title loads the same way, as its own lazy part fetched in the background from the title, so the first screen's download has room for floor 3. A screen that has already arrived is shown at once with no stand-in; one still on its way shows its stand-in (a heading naming the screen, so focus lands at once), and when it arrives focus moves to its own heading if the stand-in had it (the failed note's heading takes focus the same way). A failed load shows the failed note with Try again, which makes the screen again so the network is asked again, and asks whether a newer version is online; the game state is never touched, because loading a screen is not an action. Version 1.9: a screen's load is marked as a failed load when it rejects, so the boundary can tell it from a screen whose own code breaks; that one gets the crashed note with Back to the title instead of Try again, asks for no update check, and is written to the console.
 */
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { ComponentType, ReactNode, RefObject } from 'react'
import type { Screen } from '../game/flow.ts'
import { LiveRegion } from '../ui/LiveRegion.tsx'
import { StickyNote } from '../ui/StickyNote.tsx'
import { AccentContext } from '../ui/Button.tsx'
import { UpdateNotice } from './UpdateNotice.tsx'
import { useUpdateCheck } from './useUpdateCheck.ts'
import { TitleScreen } from '../screens/TitleScreen.tsx'
import { RepoStandIn } from '../screens/repo/RepoFrame.tsx'
import { ScreenCrashed, ScreenStandIn } from '../screens/ScreenStandIn.tsx'
import { LoadBoundary, loadFailed } from '../ui/LoadBoundary.tsx'
import type { ArenaHandle } from '../arena/types.ts'
import { useGame } from './GameProvider.tsx'
import { arrivedScreen, loadScreen } from './prefetchScreens.ts'
import type { LazyScreen, ScreenProps } from './prefetchScreens.ts'

/** The fixed save-failed line from the design doc. */
export const SAVE_FAILED_NOTE = 'Your progress may not be kept on this browser.'

// Moves focus to the screen's first stop: the part it opened at (data-focus-first) or its heading.
function focusScreen(main: HTMLElement | null): void {
  const first = main?.querySelector<HTMLElement>('[data-focus-first]') ?? main?.querySelector<HTMLElement>('h1')
  first?.focus()
}

// Makes the component for a lazy screen: the screen itself if it has arrived, so it shows at once, otherwise React.lazy over its load, with a failed load marked as one.
function pickScreen(name: LazyScreen): ComponentType<ScreenProps> {
  return arrivedScreen(name)?.default ?? lazy(() => loadScreen(name).catch(loadFailed))
}

// Notes that the stand-in was shown, so the screen knows to take focus back when it arrives.
function Waiting({ shown, children }: { shown: RefObject<boolean>; children: ReactNode }) {
  useEffect(() => {
    shown.current = true
  }, [shown])
  return children
}

// Gives focus to what replaced the loading stand-in (the screen that arrived, or the failed note's heading) when the stand-in had it, since its heading is gone and focus fell to the page.
function FocusAfterWait({ shown, onArrive, children }: { shown: RefObject<boolean>; onArrive: () => void; children: ReactNode }) {
  useEffect(() => {
    if (shown.current && (document.activeElement === null || document.activeElement === document.body)) onArrive()
    shown.current = false
  }, [shown, onArrive])
  return children
}

// Shows one lazy screen inside the load boundary, with its stand-in while it loads or if it failed, and loads it again on Try again.
function ScreenSlot({ name, arena, onArrive }: { name: LazyScreen; arena: ScreenProps['arena']; onArrive: () => void }) {
  const { check } = useUpdateCheck()
  const [tries, setTries] = useState(0)
  const [Screen, setScreen] = useState(() => pickScreen(name))
  const shown = useRef(false)

  // Makes the screen again, so a failed load asks the network again, and remounts the boundary.
  const retry = () => {
    shown.current = true
    setScreen(() => pickScreen(name))
    setTries((n) => n + 1)
  }

  // Renders the stand-in for this screen, loading or failed to load; The Repo keeps its own, which has a way back.
  const standIn = (failed: boolean) => (name === 'repo' ? <RepoStandIn failed={failed} /> : <ScreenStandIn name={name} failed={failed} onRetry={retry} />)

  return (
    <LoadBoundary
      key={tries}
      fallback={
        <FocusAfterWait shown={shown} onArrive={onArrive}>
          {standIn(true)}
        </FocusAfterWait>
      }
      crashed={<ScreenCrashed name={name} />}
      onError={check}
    >
      <Suspense fallback={<Waiting shown={shown}>{standIn(false)}</Waiting>}>
        <FocusAfterWait shown={shown} onArrive={onArrive}>
          <Screen arena={arena} />
        </FocusAfterWait>
      </Suspense>
    </LoadBoundary>
  )
}

// Picks the component for the screen the game flow is on: the title at once, every other screen through its lazy slot.
function CurrentScreen({ arena, onArrive }: { arena: ScreenProps['arena']; onArrive: () => void }) {
  const { state } = useGame()
  if (state.screen === 'title') return <TitleScreen />
  return <ScreenSlot key={state.screen} name={state.screen} arena={arena} onArrive={onArrive} />
}

// Renders the current screen inside the page's main area; the fight screen gets the arena to mount.
export function Screens({ arena }: { arena: (el: HTMLElement) => Promise<ArenaHandle> }) {
  const { state } = useGame()
  const { status } = useUpdateCheck()
  const newer = status === 'newer'
  const main = useRef<HTMLElement>(null)
  const shown = useRef<Screen>(state.screen)

  useEffect(() => {
    if (shown.current === state.screen) return
    shown.current = state.screen
    focusScreen(main.current)
  }, [state.screen])

  // Focuses what replaced a loading stand-in; the same function every render, so the check after the wait runs once.
  const [onArrive] = useState(() => () => focusScreen(main.current))

  return (
    <>
      <main ref={main} className="app-main">
        {state.saveFailed && <StickyNote tone="warn">{SAVE_FAILED_NOTE}</StickyNote>}
        {newer && <UpdateNotice />}
        <AccentContext.Provider value={!newer}>
          <CurrentScreen arena={arena} onArrive={onArrive} />
        </AccentContext.Provider>
      </main>
      <LiveRegion />
    </>
  )
}
