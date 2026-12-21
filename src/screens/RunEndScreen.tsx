/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 2.0
 * Intent: The end of a run, won or lost: what happened in kind words, the Bug Bounty banked and why, the concepts proved, and New run, Go to The Repo or Title.
 * Decision: A loss is said plainly and kindly ("A bug got you this time."), never as a failure of the player, and the banked share is spelled out in words so the reward for trying is clear. New run starts a fresh shuffled run straight away on the player's last difficulty, so trying again is one press; the save-failed note shows here from the screen frame like everywhere else. After the tutorial the senior dev note says what New run leads to. A won run names the boss it beat in that boss's own words: the Logic Bomb is defused, the Hydra is untangled. New run passes the perks the save owns, as the title does. Go to The Repo is plain, beside Title, since spending the bank is the next thing a player may want after seeing it grow; the bank line says when Warm cache's starting Bug Bounty was left out of it. A run that passed a typed room never claims a boss was beaten: a won run's lede then says the player made it past the boss, which is true whether that boss was passed or beaten, and a tutorial with a pass says in words, under the bank line, that the first day proved no concepts while its card fights still count. Arriving at a lost run plays the slow fall; a won run plays nothing here, since a beaten final boss already played its flourish on its bug report, and a run won past a passed boss beat nothing. Version 1.8 (stage 5, Task 8): a three-floor run ends at the Memory Leak, which is plugged; each boss's word sits in one small table. Version 1.9 (stage 6, Task 1): New run starts with RULES_VERSION, as the title does, so the next run is played under today's rules and its log says so. Version 2.0 (stage 6, Task 11): a lost run names the bug that got the player, from the room the run ended in, and says only that a bug did when the room had none, such as the first day's notes.
 */
import { useGame } from '../app/GameProvider.tsx'
import { RULES_VERSION } from '../game/actions.ts'
import { useSoundOnArrive } from '../app/SoundProvider.tsx'
import { newSeed } from '../app/browser.ts'
import { Button } from '../ui/Button.tsx'
import { DevNote } from './tutorial/DevNote.tsx'
import { bankedInWords, bugName, tiersInWords } from './between/words.ts'
import type { AnyBugId } from '../core/bugs.ts'

/** The tutorial's run end line after a typed room was passed. */
export const TUTORIAL_PASSED_LINE = "You passed a typed room, so this first day didn't prove any concepts. Card fights still count."

/** What beating each boss did to it, in its own words; any other boss is defused, as the Logic Bomb is. */
const BEATEN_WORDS: Partial<Record<AnyBugId, string>> = { spaghettiHydra: 'untangled', memoryLeak: 'plugged' }

// Says what a won run did to its boss: a bomb is defused, a Hydra untangled, a leak plugged; after a pass, only that the player made it past.
function bossBeaten(boss: AnyBugId, passed: boolean): string {
  if (passed) return `You made it past the ${bugName(boss)}.`
  return `The ${bugName(boss)} is ${BEATEN_WORDS[boss] ?? 'defused'}.`
}

// Renders the end of the run.
export function RunEndScreen() {
  const { state, dispatch } = useGame()
  const run = state.run!
  const won = state.outcome === 'won'
  const boss = state.floor?.rooms.find((r) => r.id === state.floor?.bossId)?.bugId
  const lostTo = won ? undefined : state.floor?.rooms.find((r) => r.id === state.roomId)?.bugId
  useSoundOnArrive(won ? null : 'runLost', run)

  // Goes back through the title and starts a fresh run on the last difficulty picked.
  function newRun() {
    dispatch({ type: 'continue' })
    dispatch({ type: 'startRun', seed: newSeed(), difficulty: state.save.settings.difficulty, perks: [...state.save.perks], rules: RULES_VERSION })
  }

  return (
    <div className="between run-end">
      <header className="between-header">
        <h1 id="screen-heading" tabIndex={-1}>
          {won ? 'Run won' : 'Run over'}
        </h1>
        <p className="lede">{won ? bossBeaten(boss ?? 'logicBomb', run.passedTyped) : lostTo !== undefined ? `The ${bugName(lostTo)} got you this time.` : 'A bug got you this time.'}</p>
      </header>
      {state.tutorial && <DevNote roomId="run-end-first" />}
      <p className="run-end-bank">{bankedInWords(run, state.banked)}</p>
      {state.tutorial && run.passedTyped && <p>{TUTORIAL_PASSED_LINE}</p>}
      <p>Your bank now holds {state.save.bankedBounty} Bug Bounty.</p>
      {run.provedTiers.length > 0 && <p>Concepts proved this run: {tiersInWords(run.provedTiers)}</p>}
      {!won && <p>Every run teaches the next one. The bugs will be here when you're ready.</p>}
      <div className="actions">
        <Button variant="accent" onClick={newRun}>
          New run
        </Button>
        <Button variant="plain" onClick={() => dispatch({ type: 'openRepo' })}>
          Go to The Repo
        </Button>
        <Button variant="plain" onClick={() => dispatch({ type: 'toTitle' })}>
          Title
        </Button>
      </div>
    </div>
  )
}
