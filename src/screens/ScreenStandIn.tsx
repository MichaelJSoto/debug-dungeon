/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: The stand-in that shows in place of a game screen while its lazy part loads, or if it fails to: a heading naming the screen, a loading line, or the failed note with Try again.
 * Decision: The screens are fetched in the background from the title, so this mostly shows on a slow network or when a load fails; it is never a blank page. The heading names the kind of screen without reading the run (a floor number or a bug's name would pull the game's words into the first screen), and focus lands on it at once so a keyboard or screen reader user knows where they are; the real heading takes focus when the screen arrives. The failed note says plainly that the run is safe, since nothing in the game changed, and Try again is the one accent; the app also asks whether a newer version is online, and if one is, its Reload takes the accent instead. It follows The Repo's stand-in (same layout, same calm voice), and The Repo keeps its own stand-in because it has a way back.
 */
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
