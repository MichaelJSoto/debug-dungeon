/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 2.1
 * Intent: The title screen: start the first-day tutorial (or skip it), start a new run with a difficulty pick, go to The Repo, and open the settings.
 * Decision: A new player gets one clear accent action, Start your first day, with skipping as a quiet side path; once the tutorial has proved tiers 1 to 3, New run takes that place. When a run is saved, Continue run takes the accent and the start button steps down to quiet, because picking up where they left off is what a returning player most likely wants. The difficulty pick and the settings each replace the title's content when opened, so there is only ever one accent button and focus always lands on the new content. A run that couldn't carry over gets a calm info note, not a warning, because nothing banked was lost. A browser that can't run Python is told so on the title, before a run starts, as an info note, because card fights still work, and the note adds that typed rooms can be passed, for no reward. A new run starts with the perks the save owns, passed in the startRun action so the run log records them. Go to The Repo is always there as a plain button, so the one accent stays on the main action. Version 1.6: pressing Continue run, New run (or Skip the tutorial), Start your first day or Play the first day again starts fetching the game screens at once, without waiting for idle time, since a run is about to need them. Version 1.7 (stage 6, Task 1): a new run and the first day start with RULES_VERSION, so the run log records the rules they are played under and the full hint is free on Beginner, and the Beginner line names all four things that make it gentler: the syntax hint from the start, the free full hint, a walkthrough for each new idea, and the bigger bank. Version 1.8 (stage 6, Task 11): a run in progress is never ended without the player choosing it. With a run saved, the difficulty pick says above Start run that a new run ends the run going, and the first day's button opens a small check in the title's own view pattern (heading, the same words for the first day, Start the first day and Back), which Back leaves with the run kept and focus on the button that opened it. With no run saved, both start as before. Version 1.9 (stage 6, Task 11): the Beginner line is tightened for a phone at text size 1.5, keeping all four facts: Syntax hint from the start, a free full hint, a walkthrough for each new idea, and you keep 50% of your Bug Bounty. Student's line is unchanged. Version 2.0 (stage 6): both warnings now say what a replaced run loses. Bug Bounty is banked and concepts are saved only when a run ends, so a player who thought the old run still counted would have lost both without being told. Version 2.1 (stage 7): a returning player is greeted at their desk, since The Repo is a screen of its own, and a run a reload ended is explained in an info note.
 */
import { useEffect, useId, useRef, useState } from 'react'
import type { Difficulty } from '../core/run.ts'
import { useGame } from '../app/GameProvider.tsx'
import { RULES_VERSION } from '../game/actions.ts'
import { RUN_DROPPED_NOTE, RUN_LOST_NOTE } from '../app/appState.ts'
import { newSeed } from '../app/browser.ts'
import { Button } from '../ui/Button.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { StickyNote } from '../ui/StickyNote.tsx'
import { useRunner } from '../app/RunnerProvider.tsx'
import { TITLE_UNSUPPORTED_NOTE } from '../app/support.ts'
import { SettingsPanel } from './SettingsPanel.tsx'
import { prefetchScreens, rightAway } from '../app/prefetchScreens.ts'

/** Which part of the title is showing. */
type View = 'home' | 'difficulty' | 'settings' | 'firstDay'

/** What goes with a run that a new one replaces: neither is saved until a run ends. */
const WHAT_IS_LOST = "You'll lose its Bug Bounty and any concepts it proved."

/** What the difficulty pick says above Start run when a run is in progress. */
export const NEW_RUN_ENDS_RUN = `Starting a new run ends the run you have going. ${WHAT_IS_LOST}`

/** What the first day's check says when a run is in progress. */
export const FIRST_DAY_ENDS_RUN = `Starting the first day ends the run you have going. ${WHAT_IS_LOST}`

const DIFFICULTIES: { value: Difficulty; label: string; hint: string }[] = [
  { value: 'beginner', label: 'Beginner', hint: 'Syntax hint from the start, a free full hint, a walkthrough for each new idea, and you keep 50% of your Bug Bounty.' },
  { value: 'student', label: 'Student', hint: 'Hints wait until you ask, and you keep 25% of your Bug Bounty when a run ends.' },
]

// Tells whether the save has proved tiers 1, 2 and 3, which the first-day tutorial does.
function finishedFirstDay(proved: number[]): boolean {
  return [1, 2, 3].every((tier) => proved.includes(tier))
}

// Starts fetching the game screens now, for a press that means a run is about to start.
function fetchScreensNow(): void {
  void prefetchScreens(undefined, rightAway)
}

// Renders the difficulty pick for a new run, starting on the player's last choice, and says above Start run when starting will end the run in progress.
function DifficultyPick({ endsRun, onBack }: { endsRun: boolean; onBack: () => void }) {
  const { state, dispatch } = useGame()
  const [difficulty, setDifficulty] = useState<Difficulty>(state.save.settings.difficulty)
  const legend = useRef<HTMLHeadingElement>(null)
  const ids = useId()

  useEffect(() => {
    legend.current?.focus()
  }, [])

  // Remembers the pick for next time and starts a freshly shuffled run.
  function start() {
    dispatch({ type: 'settings', patch: { difficulty } })
    dispatch({ type: 'startRun', seed: newSeed(), difficulty, perks: [...state.save.perks], rules: RULES_VERSION })
  }

  return (
    <div className="stack">
      <h2 ref={legend} tabIndex={-1} id={`${ids}-title`}>
        How hard should it be?
      </h2>
      <fieldset className="field" aria-labelledby={`${ids}-title`}>
        {DIFFICULTIES.map((d) => (
          <label key={d.value} className="choice">
            <input
              type="radio"
              name={`${ids}-difficulty`}
              value={d.value}
              checked={difficulty === d.value}
              aria-describedby={`${ids}-${d.value}`}
              onChange={() => setDifficulty(d.value)}
            />
            <span>
              {d.label}
              <span id={`${ids}-${d.value}`} className="choice-hint">
                {d.hint}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {endsRun && <StickyNote tone="info">{NEW_RUN_ENDS_RUN}</StickyNote>}
      <div className="actions">
        <Button variant="accent" onClick={start}>
          Start run
        </Button>
        <Button variant="plain" onClick={onBack}>
          Back
        </Button>
      </div>
    </div>
  )
}

// Asks before the first day starts over a run in progress, saying the run will end; Back keeps the run.
function FirstDayCheck({ onStart, onBack }: { onStart: () => void; onBack: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    heading.current?.focus()
  }, [])

  return (
    <div className="stack">
      <h2 ref={heading} tabIndex={-1}>
        Start the first day?
      </h2>
      <StickyNote tone="info">{FIRST_DAY_ENDS_RUN}</StickyNote>
      <div className="actions">
        <Button variant="accent" onClick={onStart}>
          Start the first day
        </Button>
        <Button variant="plain" onClick={onBack}>
          Back
        </Button>
      </div>
    </div>
  )
}

// Renders the title screen and whichever of its views is open.
export function TitleScreen() {
  const { state, dispatch, canContinue } = useGame()
  const runner = useRunner()
  const [view, setView] = useState<View>('home')
  const start = canContinue ? 'quiet' : 'accent'
  const side = canContinue ? 'plain' : 'quiet'
  const returnTo = useRef<'settings' | 'difficulty' | 'firstDay' | null>(null)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const runButton = useRef<HTMLButtonElement>(null)
  const firstDayButton = useRef<HTMLButtonElement>(null)
  const veteran = finishedFirstDay(state.save.provedTiers)

  useEffect(() => {
    if (view !== 'home' || returnTo.current === null) return
    ;(returnTo.current === 'settings' ? settingsButton : returnTo.current === 'firstDay' ? firstDayButton : runButton).current?.focus()
    returnTo.current = null
  }, [view])

  // Opens the difficulty pick for a new run and starts fetching the screens the run will need.
  function pickDifficulty() {
    fetchScreensNow()
    setView('difficulty')
  }

  // Starts the first-day tutorial, fetching its screens at once.
  function startFirstDay() {
    fetchScreensNow()
    dispatch({ type: 'startTutorial', rules: RULES_VERSION })
  }

  // Starts the first day at once, or asks first when it would end the run in progress.
  function firstDay() {
    if (canContinue) setView('firstDay')
    else startFirstDay()
  }

  // Continues the saved run, fetching its screens at once.
  function continueRun() {
    fetchScreensNow()
    dispatch({ type: 'continueRun' })
  }

  // Goes back to the title's main view and puts focus back on the button that opened the side view.
  function back(from: 'settings' | 'difficulty' | 'firstDay') {
    returnTo.current = from
    setView('home')
  }

  return (
    <Sheet className="title" aria-labelledby="title-heading">
      <h1 id="title-heading" tabIndex={-1}>
        Debug Dungeon
      </h1>
      {view === 'settings' && <SettingsPanel onDone={() => back('settings')} />}
      {view === 'difficulty' && <DifficultyPick endsRun={canContinue} onBack={() => back('difficulty')} />}
      {view === 'firstDay' && <FirstDayCheck onStart={startFirstDay} onBack={() => back('firstDay')} />}
      {view === 'home' && (
        <div className="stack">
          <p className="lede">
            {veteran
              ? 'Back at your desk. The bugs moved things around while you were out.'
              : "It's your first day as an intern, and the codebase is crawling with bugs. A little Python will sort them out."}
          </p>
          {state.notes.includes('runDropped') && <StickyNote tone="info">{RUN_DROPPED_NOTE}</StickyNote>}
          {state.notes.includes('runLost') && <StickyNote tone="info">{RUN_LOST_NOTE}</StickyNote>}
          {runner.status === 'unsupported' && <StickyNote tone="info">{TITLE_UNSUPPORTED_NOTE}</StickyNote>}
          {state.save.bankedBounty > 0 && <p className="meta">Bug Bounty banked: {state.save.bankedBounty}</p>}
          <div className="actions">
            {canContinue && (
              <Button variant="accent" onClick={continueRun}>
                Continue run
              </Button>
            )}
            {veteran ? (
              <>
                <Button ref={runButton} variant={start} onClick={pickDifficulty}>
                  New run
                </Button>
                <Button ref={firstDayButton} variant={side} onClick={firstDay}>
                  Play the first day again
                </Button>
              </>
            ) : (
              <>
                <Button ref={firstDayButton} variant={start} onClick={firstDay}>
                  Start your first day
                </Button>
                <Button ref={runButton} variant={side} onClick={pickDifficulty}>
                  Skip the tutorial
                </Button>
              </>
            )}
            <Button variant="plain" onClick={() => dispatch({ type: 'openRepo' })}>
              Go to The Repo
            </Button>
            <Button ref={settingsButton} variant="plain" onClick={() => setView('settings')}>
              Settings
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
