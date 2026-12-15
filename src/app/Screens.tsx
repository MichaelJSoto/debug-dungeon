/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: Shows the screen the game flow is on, the save-failed note when the browser would not keep progress, and the live region; moves focus to each new screen's heading.
 * Decision: Moving focus to the heading on every screen change tells keyboard and screen reader users where they are, the way a page load would. Screens that later steps build show a plain placeholder until then, with a way back to the title.
 */
import { useEffect, useRef } from 'react'
import type { Screen } from '../game/flow.ts'
import { Button } from '../ui/Button.tsx'
import { LiveRegion } from '../ui/LiveRegion.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { StickyNote } from '../ui/StickyNote.tsx'
import { TitleScreen } from '../screens/TitleScreen.tsx'
import { FightScreen } from '../screens/FightScreen.tsx'
import { TypedScreen } from '../screens/TypedScreen.tsx'
import { MapScreen } from '../screens/MapScreen.tsx'
import type { ArenaHandle } from '../arena/types.ts'
import { useGame } from './GameProvider.tsx'

/** The fixed save-failed line from the design doc. */
export const SAVE_FAILED_NOTE = 'Your progress may not be kept on this browser.'

const PLACEHOLDER_TITLES: Record<Exclude<Screen, 'title' | 'map' | 'fight' | 'typed'>, string> = {
  report: 'Bug report',
  reward: 'Pick a card',
  shop: 'Shop',
  rest: 'Rest',
  runEnd: 'Run over',
}

// Shows a heading for a screen that is not built yet, with a way back to the title.
function Placeholder({ screen }: { screen: Exclude<Screen, 'title' | 'map' | 'fight' | 'typed'> }) {
  const { dispatch } = useGame()
  return (
    <Sheet aria-labelledby="screen-heading">
      <h1 id="screen-heading" tabIndex={-1}>
        {PLACEHOLDER_TITLES[screen]}
      </h1>
      <p>This screen is still being built.</p>
      <div className="actions">
        <Button variant="plain" onClick={() => dispatch({ type: 'toTitle' })}>
          Back to title
        </Button>
      </div>
    </Sheet>
  )
}

// Renders the current screen inside the page's main area; the fight screen gets the arena to mount.
export function Screens({ arena }: { arena: (el: HTMLElement) => Promise<ArenaHandle> }) {
  const { state } = useGame()
  const main = useRef<HTMLElement>(null)
  const shown = useRef<Screen>(state.screen)

  useEffect(() => {
    if (shown.current === state.screen) return
    shown.current = state.screen
    main.current?.querySelector<HTMLElement>('h1')?.focus()
  }, [state.screen])

  return (
    <>
      <main ref={main} className="app-main">
        {state.saveFailed && <StickyNote tone="warn">{SAVE_FAILED_NOTE}</StickyNote>}
        {state.screen === 'title' ? (
          <TitleScreen />
        ) : state.screen === 'map' ? (
          <MapScreen />
        ) : state.screen === 'fight' ? (
          <FightScreen arena={arena} />
        ) : state.screen === 'typed' ? (
          <TypedScreen />
        ) : (
          <Placeholder screen={state.screen} />
        )}
      </main>
      <LiveRegion />
    </>
  )
}
