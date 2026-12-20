/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.1
 * Intent: The stand-in that shows in place of a game screen while its lazy part loads, or if it fails to: a heading naming the screen, a loading line, or the failed note with Try again; and the note that shows if a screen's own code breaks, with a way back to the title.
 * Decision: The screens are fetched in the background from the title, so this mostly shows on a slow network or when a load fails; it is never a blank page. The heading names the kind of screen without reading the run (a floor number or a bug's name would pull the game's words into the first screen), and focus lands on it at once so a keyboard or screen reader user knows where they are; the real heading takes focus when the screen arrives. The failed note says plainly that the run is safe, since nothing in the game changed, and Try again is the one accent; the app also asks whether a newer version is online, and if one is, its Reload takes the accent instead. It follows The Repo's stand-in (same layout, same calm voice), and The Repo keeps its own stand-in because it has a way back. Version 1.1 (stage 5): a screen whose code breaks while it shows is not a failed load, so Try again would only break it again; it gets its own note under the same heading, in the same calm voice, with Back to the title as the one accent. With a run on the go the note says Continue run on the title picks it up (the run log is kept, since going to the title is never logged); with none it says nothing banked was lost. Focus moves to its heading if the broken screen took focus with it, so a keyboard user is never left on the page.
 */
import { useEffect, useRef } from 'react'
import { useGame } from '../app/GameProvider.tsx'
import type { LazyScreen } from '../app/prefetchScreens.ts'
import { Button } from '../ui/Button.tsx'

/** The heading the stand-in shows for each game screen; The Repo has a stand-in of its own. */
export const STAND_IN_HEADINGS: Record<Exclude<LazyScreen, 'repo'>, string> = {
  map: 'Floor map',
  fight: 'Fight',
  typed: 'Typed room',
  report: 'Bug report',
  reward: 'Pick a card',
  shop: 'Shop',
  rest: 'Rest',
  betweenFloors: 'Between floors',
  runEnd: 'End of the run',
}

/** The line under the heading while the screen loads. */
export const SCREEN_LOADING_LINE = 'Opening the next screen.'

/** What the stand-in says if the screen's part fails to load. */
export const SCREEN_FAILED_NOTE = "This screen didn't load this time. Your run is safe, right where you left it."

/** The words on the retry button. */
export const TRY_AGAIN = 'Try again'

/** What the note says when a screen's code broke with a run on the go. */
export const SCREEN_CRASHED_NOTE = 'Something broke on this screen. Your run is kept: Continue run on the title picks it up where you left off.'

/** What the note says when a screen's code broke with no run on the go. */
export const SCREEN_CRASHED_NO_RUN_NOTE = 'Something broke on this screen. Nothing you banked was lost.'

/** The words on the button that leaves a broken screen. */
export const BACK_TO_TITLE = 'Back to the title'

// Renders a game screen's heading with a loading line, or with the failed note and Try again once its part has failed.
export function ScreenStandIn({ name, failed, onRetry }: { name: Exclude<LazyScreen, 'repo'>; failed: boolean; onRetry: () => void }) {
  return (
    <div className="between" aria-busy={!failed}>
      <h1 id="screen-heading" tabIndex={-1}>
        {STAND_IN_HEADINGS[name]}
      </h1>
      {failed ? (
        <>
          <p>{SCREEN_FAILED_NOTE}</p>
          <div className="actions">
            <Button variant="accent" onClick={onRetry}>
              {TRY_AGAIN}
            </Button>
          </div>
        </>
      ) : (
        <p className="meta">{SCREEN_LOADING_LINE}</p>
      )}
    </div>
  )
}

// Renders the note for a screen whose code broke: the screen's heading, what is safe, and Back to the title; takes focus if the broken screen left it on the page.
export function ScreenCrashed({ name }: { name: LazyScreen }) {
  const { dispatch, runSaved } = useGame()
  const heading = useRef<HTMLHeadingElement>(null)

  // Puts focus on the heading when the broken screen took focus with it.
  useEffect(() => {
    if (document.activeElement === null || document.activeElement === document.body) heading.current?.focus()
  }, [])

  return (
    <div className="between">
      <h1 id="screen-heading" tabIndex={-1} ref={heading}>
        {name === 'repo' ? 'The Repo' : STAND_IN_HEADINGS[name]}
      </h1>
      <p>{runSaved ? SCREEN_CRASHED_NOTE : SCREEN_CRASHED_NO_RUN_NOTE}</p>
      <div className="actions">
        <Button variant="accent" onClick={() => dispatch({ type: 'toTitle' })}>
          {BACK_TO_TITLE}
        </Button>
      </div>
    </div>
  )
}
