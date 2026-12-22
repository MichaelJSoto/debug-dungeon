/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.4
 * Intent: The rest stop: heal 30% of max HP, with the HP before and after shown, or a plain note when the player is already at full health.
 * Decision: The heal amount and the HP after are worked out with the same rest rule the game flow uses, so the button never promises a number the game won't give. At full HP the rest button would do nothing, so it isn't offered and Continue becomes the accent. In the tutorial the senior dev note explains the 30% heal under the header. Resting plays the same heal chirp a bug's heal plays, as the press heals. The heal line is written the same way as the walk down's: its HP pair joined with non-breaking spaces so a wrap never splits it, and no wider than a note (between-heal). Version 1.4 (stage 7): the button says only Rest, since the line above it already gives the heal and the HP after.
 */
import { useGame } from '../app/GameProvider.tsx'
import { useSound } from '../app/SoundProvider.tsx'
import { rest } from '../core/run.ts'
import { Button } from '../ui/Button.tsx'
import { announce } from '../ui/LiveRegion.tsx'
import { DevNote } from './tutorial/DevNote.tsx'

// Renders the rest stop.
export function RestScreen() {
  const { state, dispatch } = useGame()
  const sound = useSound()
  const run = state.run!
  const after = rest(run).hp
  const heal = after - run.hp
  const full = heal === 0

  // Rests, says the new HP, plays the heal chirp, and goes back to the map.
  function takeRest() {
    announce(`You rested and have ${after} of ${run.maxHp} HP.`)
    sound('heal')
    dispatch({ type: 'rest' })
  }

  return (
    <div className="between">
      <header className="between-header">
        <h1 id="screen-heading" tabIndex={-1}>
          Rest
        </h1>
        <p className="lede">A quiet desk and a cup of coffee before the next bug.</p>
        <p className="between-numbers">
          HP {run.hp} of {run.maxHp}
        </p>
      </header>
      {state.tutorial && state.roomId !== null && <DevNote roomId={state.roomId} />}
      {full ? (
        <p>You're already at full health.</p>
      ) : (
        <p className="between-heal">
          Resting heals {heal} HP, so you'll have {after}&nbsp;of&nbsp;{run.maxHp}.
        </p>
      )}
      <div className="actions">
        {full ? (
          <Button variant="accent" onClick={() => dispatch({ type: 'continue' })}>
            Continue
          </Button>
        ) : (
          <>
            <Button variant="accent" onClick={takeRest}>
              Rest
            </Button>
            <Button variant="quiet" onClick={() => dispatch({ type: 'continue' })}>
              Leave without resting
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
