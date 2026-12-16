/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.0
 * Intent: The parts of The Repo the first screen keeps: the words of its Back button, and the stand-in that shows while The Repo's lazy part loads or if it fails to.
 * Decision: The Repo loads as its own part, so for a moment there is nothing to show; the stand-in carries the same heading, so focus lands on "The Repo" at once and a screen reader hears where the player is. A failed load says plainly that nothing banked was lost and keeps Back as the one accent, while the app asks whether a newer version is online. Back says where it goes, because The Repo can open from the title or from a bug report in the middle of a run.
 */
import { useGame } from '../../app/GameProvider.tsx'
import type { RepoView } from '../../game/flow.ts'
import { Button } from '../../ui/Button.tsx'

/** The words on The Repo's Back button, by the screen it returns to. */
export const REPO_BACK: Record<RepoView['from'], string> = {
  title: 'Back to the title',
  report: 'Back to the bug report',
}

/** What the stand-in says if The Repo's part fails to load. */
export const REPO_FAILED_NOTE = "The Repo didn't load this time. Your banked Bug Bounty and proved concepts are safe."

// Renders The Repo's heading with a loading line, or with the failed note and Back once the part has failed.
export function RepoStandIn({ failed }: { failed: boolean }) {
  const { state, dispatch } = useGame()
  return (
    <div className="between" aria-busy={!failed}>
      <h1 id="screen-heading" tabIndex={-1}>
        The Repo
      </h1>
      {failed ? (
        <>
          <p>{REPO_FAILED_NOTE}</p>
          <div className="actions">
            <Button variant="accent" onClick={() => dispatch({ type: 'closeRepo' })}>
              {REPO_BACK[state.repo?.from ?? 'title']}
            </Button>
          </div>
        </>
      ) : (
        <p className="meta">Opening The Repo.</p>
      )}
    </div>
  )
}
