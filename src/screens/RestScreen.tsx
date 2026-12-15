/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: The rest stop: heal 30% of max HP, with the HP before and after shown, or a plain note when the player is already at full health.
 * Decision: The heal amount and the HP after are worked out with the same rest rule the game flow uses, so the button never promises a number the game won't give. At full HP the rest button would do nothing, so it isn't offered and Continue becomes the accent. In the tutorial the senior dev note explains the 30% heal under the header.
 */
import { useGame } from '../app/GameProvider.tsx'
import { rest } from '../core/run.ts'
import { Button } from '../ui/Button.tsx'
import { announce } from '../ui/LiveRegion.tsx'
import { DevNote } from './tutorial/DevNote.tsx'

// Renders the rest stop.
export function RestScreen() {
  const { state, dispatch } = useGame()
  const run = state.run!
  const after = rest(run).hp
  const heal = after - run.hp
  const full = heal === 0

  // Rests, says the new HP, and goes back to the map.
  function takeRest() {
    announce(`You rested and have ${after} of ${run.maxHp} HP.`)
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
        <p>
          Resting heals {heal} HP, so you'll have {after} of {run.maxHp}.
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
              Rest (heal {heal} HP)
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
