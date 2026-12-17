/*
 * Programmer: Michael Soto
 * Date: 2026-12-17
 * Version: 1.3
 * Intent: The walk down between floors after the Logic Bomb: the senior dev's note about floor 2, the HP heal in words with the HP before and after, and one button, "Go down to floor 2".
 * Decision: The heal and the HP after are worked out with the same healBetweenFloors rule the game flow uses on descend, so the screen never promises a number the game won't give. The note is the point of the screen, so it shows in full with no Got it button to put it away, and it sits straight on the page, not inside another box. At full HP the heal line says so instead of offering 0 HP. The heal line's HP pair is joined with non-breaking spaces, so a wrap never leaves "32" at the end of one row and "of 40" on the next, and the line is no wider than the note above it (between-heal), so the column keeps one right edge. The one button is the accent; descending is read out to screen readers, and focus then moves to the floor 2 map's heading like every screen change. A Logic Bomb passed in a browser that can't run Python is not a floor cleared, so the heading and lede say the floor is done and the room was passed, never that the bomb was defused. Going down plays the heal chirp when the walk heals something, and nothing at full HP, since nothing heals then.
 */
import { useGame } from '../app/GameProvider.tsx'
import { useSound } from '../app/SoundProvider.tsx'
import { BETWEEN_FLOORS_HEAL_PERCENT, healBetweenFloors } from '../core/run.ts'
import { Button } from '../ui/Button.tsx'
import { announce } from '../ui/LiveRegion.tsx'
import { DevNote } from './tutorial/DevNote.tsx'

// Renders the between floors screen.
export function BetweenFloorsScreen() {
  const { state, dispatch } = useGame()
  const sound = useSound()
  const run = state.run!
  const after = healBetweenFloors(run).hp
  const heal = after - run.hp
  const passed = run.floorsCleared === 0

  // Goes down to floor 2, saying the HP the player arrives with and playing the heal chirp if the walk heals.
  function goDown() {
    announce(`You went down to floor 2 with ${after} of ${run.maxHp} HP.`)
    if (heal > 0) sound('heal')
    dispatch({ type: 'descend' })
  }

  return (
    <div className="between">
      <header className="between-header">
        <h1 id="screen-heading" tabIndex={-1}>
          {passed ? 'Floor 1 done' : 'Floor 1 cleared'}
        </h1>
        <p className="lede">
          {passed ? "You passed the Logic Bomb's room, so floor 1 isn't counted as cleared." : 'The Logic Bomb is defused.'} The stairs down are at the end of the hall.
        </p>
        <p className="between-numbers">
          HP {run.hp} of {run.maxHp}
        </p>
      </header>
      <DevNote roomId="between-floors" dismissible={false} />
      {heal === 0 ? (
        <p className="between-heal">
          You're at full health, so you'll start floor 2 with {after}&nbsp;of&nbsp;{run.maxHp}.
        </p>
      ) : (
        <p className="between-heal">
          The walk down heals {BETWEEN_FLOORS_HEAL_PERCENT}% of your max HP: {heal} HP, so you'll start floor 2 with {after}&nbsp;of&nbsp;{run.maxHp}.
        </p>
      )}
      <div className="actions">
        <Button variant="accent" onClick={goDown}>
          Go down to floor 2
        </Button>
      </div>
    </div>
  )
}
