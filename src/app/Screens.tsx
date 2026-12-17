/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.7
 * Intent: Shows the screen the game flow is on, the save-failed note when the browser would not keep progress, the new version note when one is online, and the live region; moves focus to each new screen's heading.
 * Decision: Moving focus to the heading on every screen change tells keyboard and screen reader users where they are, the way a page load would; a screen opened at a part of itself (The Repo at a tier's card) marks that part with data-focus-first and focus goes there instead. Every screen in the game flow has its own component. While the new version note shows, its Reload takes the accent and the screen's own accent steps down to plain. The Repo is loaded with React.lazy so its screen and words stay out of the first screen's download; its stand-in has the same heading, so focus lands there at once, and a failed load keeps a way back and asks whether a newer version is online.
 */
import { Suspense, lazy, useEffect, useRef } from 'react'
import type { Screen } from '../game/flow.ts'
import { LiveRegion } from '../ui/LiveRegion.tsx'
import { StickyNote } from '../ui/StickyNote.tsx'
import { AccentContext } from '../ui/Button.tsx'
import { UpdateNotice } from './UpdateNotice.tsx'
import { useUpdateCheck } from './useUpdateCheck.ts'
import { TitleScreen } from '../screens/TitleScreen.tsx'
import { FightScreen } from '../screens/FightScreen.tsx'
import { TypedScreen } from '../screens/TypedScreen.tsx'
import { MapScreen } from '../screens/MapScreen.tsx'
import { ReportScreen } from '../screens/ReportScreen.tsx'
import { RestScreen } from '../screens/RestScreen.tsx'
import { RewardScreen } from '../screens/RewardScreen.tsx'
import { RunEndScreen } from '../screens/RunEndScreen.tsx'
import { ShopScreen } from '../screens/ShopScreen.tsx'
import { BetweenFloorsScreen } from '../screens/BetweenFloorsScreen.tsx'
import { RepoStandIn } from '../screens/repo/RepoFrame.tsx'
import { LoadBoundary } from '../ui/LoadBoundary.tsx'
import type { ArenaHandle } from '../arena/types.ts'
import { useGame } from './GameProvider.tsx'

const RepoScreen = lazy(() => import('../screens/RepoScreen.tsx'))

/** The fixed save-failed line from the design doc. */
export const SAVE_FAILED_NOTE = 'Your progress may not be kept on this browser.'

// Picks the component for the screen the game flow is on.
function CurrentScreen({ arena }: { arena: (el: HTMLElement) => Promise<ArenaHandle> }) {
  const { state } = useGame()
  const { check } = useUpdateCheck()
  switch (state.screen) {
    case 'title':
      return <TitleScreen />
    case 'map':
      return <MapScreen />
    case 'fight':
      return <FightScreen arena={arena} />
    case 'typed':
      return <TypedScreen />
    case 'report':
      return <ReportScreen />
    case 'reward':
      return <RewardScreen />
    case 'shop':
      return <ShopScreen />
    case 'rest':
      return <RestScreen />
    case 'betweenFloors':
      return <BetweenFloorsScreen />
    case 'runEnd':
      return <RunEndScreen />
    case 'repo':
      return (
        <LoadBoundary fallback={<RepoStandIn failed />} onError={check}>
          <Suspense fallback={<RepoStandIn failed={false} />}>
            <RepoScreen />
          </Suspense>
        </LoadBoundary>
      )
  }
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
    const first = main.current?.querySelector<HTMLElement>('[data-focus-first]') ?? main.current?.querySelector<HTMLElement>('h1')
    first?.focus()
  }, [state.screen])

  return (
    <>
      <main ref={main} className="app-main">
        {state.saveFailed && <StickyNote tone="warn">{SAVE_FAILED_NOTE}</StickyNote>}
        {newer && <UpdateNotice />}
        <AccentContext.Provider value={!newer}>
          <CurrentScreen arena={arena} />
        </AccentContext.Provider>
      </main>
      <LiveRegion />
    </>
  )
}
