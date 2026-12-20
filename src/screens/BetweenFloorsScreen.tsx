/*
 * Programmer: Michael Soto
 * Date: 2026-12-17
 * Version: 1.4
 * Intent: The walk down between floors, after the Logic Bomb and again after the Hydra: the senior dev's note about the floor below, the HP heal in words with the HP before and after, and one button, "Go down to floor 2" or "Go down to floor 3".
 * Decision: The heal and the HP after are worked out with the same healBetweenFloors rule the game flow uses on descend, so the screen never promises a number the game won't give. The note is the point of the screen, so it shows in full with no Got it button to put it away, and it sits straight on the page, not inside another box. At full HP the heal line says so instead of offering 0 HP. The heal line's HP pair is joined with non-breaking spaces, so a wrap never leaves "32" at the end of one row and "of 40" on the next, and the line is no wider than the note above it (between-heal), so the column keeps one right edge. The one button is the accent; descending is read out to screen readers, and focus then moves to the next floor map's heading like every screen change. A boss passed in a browser that can't run Python is not a floor cleared, so the heading and lede say the floor is done and the room was passed, never that the boss was beaten. Going down plays the heal chirp when the walk heals something, and nothing at full HP, since nothing heals then. Version 1.4 (stage 5, Task 8): the screen serves every floor with one below it. Everything that names a floor (heading, lede, note, heal line, button and announcement) comes from one table keyed by the floor the run is leaving, so the walk down to floor 3 reads exactly like the walk down to floor 2, with floor 3's own note (between-floor-3). Whether the boss behind was passed comes from the game flow's bossPassed, since a run's floor count can't tell a passed Hydra from a passed Logic Bomb.
 */
import { useGame } from '../app/GameProvider.tsx'
import { useSound } from '../app/SoundProvider.tsx'
import { BETWEEN_FLOORS_HEAL_PERCENT, healBetweenFloors } from '../core/run.ts'
import { Button } from '../ui/Button.tsx'
import { announce } from '../ui/LiveRegion.tsx'
import { DevNote } from './tutorial/DevNote.tsx'

/** The words for leaving one floor: the floor below, the senior dev note about it, and what the lede says about the boss left behind, beaten or passed. */
interface WalkDown {
  below: number
  note: string
  beaten: string
  passed: string
}

/** The walk down from each floor that has one below it. */
const WALKS: Record<1 | 2, WalkDown> = {
  1: {
    below: 2,
    note: 'between-floors',
    beaten: 'The Logic Bomb is defused.',
    passed: "You passed the Logic Bomb's room, so floor 1 isn't counted as cleared.",
  },
  2: {
    below: 3,
    note: 'between-floor-3',
    beaten: 'The Spaghetti Code Hydra is untangled.',
    passed: "You passed the Hydra's room, so floor 2 isn't counted as cleared.",
  },
}

// Renders the between floors screen.
export function BetweenFloorsScreen() {
  const { state, dispatch } = useGame()
  const sound = useSound()
  const run = state.run!
  const leaving = run.floor === 1 ? 1 : 2
  const walk = WALKS[leaving]
  const after = healBetweenFloors(run).hp
  const heal = after - run.hp
  const passed = state.bossPassed
  const hpAfter = `${after}\u00a0of\u00a0${run.maxHp}`

  // Goes down a floor, saying the HP the player arrives with and playing the heal chirp if the walk heals.
  function goDown() {
    announce(`You went down to floor ${walk.below} with ${after} of ${run.maxHp} HP.`)
    if (heal > 0) sound('heal')
    dispatch({ type: 'descend' })
  }

  return (
    <div className="between">
      <header className="between-header">
        <h1 id="screen-heading" tabIndex={-1}>
          {`Floor ${leaving} ${passed ? 'done' : 'cleared'}`}
        </h1>
        <p className="lede">{`${passed ? walk.passed : walk.beaten} The stairs down are at the end of the hall.`}</p>
        <p className="between-numbers">
          HP {run.hp} of {run.maxHp}
        </p>
      </header>
      <DevNote key={walk.note} roomId={walk.note} dismissible={false} />
      <p className="between-heal">
        {heal === 0
          ? `You're at full health, so you'll start floor ${walk.below} with ${hpAfter}.`
          : `The walk down heals ${BETWEEN_FLOORS_HEAL_PERCENT}% of your max HP: ${heal} HP, so you'll start floor ${walk.below} with ${hpAfter}.`}
      </p>
      <div className="actions">
        <Button variant="accent" onClick={goDown}>
          {`Go down to floor ${walk.below}`}
        </Button>
      </div>
    </div>
  )
}
