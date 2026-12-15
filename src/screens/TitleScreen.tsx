/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: The title screen: start the first-day tutorial (or skip it), start a new run with a difficulty pick, and open the settings.
 * Decision: A new player gets one clear accent action, Start your first day, with skipping as a quiet side path; once the tutorial has proved tiers 1 to 3, New run takes that place. The difficulty pick and the settings each replace the title's content when opened, so there is only ever one accent button and focus always lands on the new content.
 */
import { useEffect, useId, useRef, useState } from 'react'
import type { Difficulty } from '../core/run.ts'
import { useGame } from '../app/GameProvider.tsx'
import { newSeed } from '../app/browser.ts'
import { Button } from '../ui/Button.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { SettingsPanel } from './SettingsPanel.tsx'

/** Which part of the title is showing. */
type View = 'home' | 'difficulty' | 'settings'

const DIFFICULTIES: { value: Difficulty; label: string; hint: string }[] = [
  { value: 'beginner', label: 'Beginner', hint: 'The syntax hint shows from the start, and you keep 50% of your Bug Bounty when a run ends.' },
  { value: 'student', label: 'Student', hint: 'Hints wait until you ask, and you keep 25% of your Bug Bounty when a run ends.' },
]

// Tells whether the save has proved tiers 1, 2 and 3, which the first-day tutorial does.
function finishedFirstDay(proved: number[]): boolean {
  return [1, 2, 3].every((tier) => proved.includes(tier))
}

// Renders the difficulty pick for a new run, starting on the player's last choice.
function DifficultyPick({ onBack }: { onBack: () => void }) {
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
    dispatch({ type: 'startRun', seed: newSeed(), difficulty })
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

// Renders the title screen and whichever of its views is open.
export function TitleScreen() {
  const { state, dispatch } = useGame()
  const [view, setView] = useState<View>('home')
  const returnTo = useRef<'settings' | 'difficulty' | null>(null)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const runButton = useRef<HTMLButtonElement>(null)
  const veteran = finishedFirstDay(state.save.provedTiers)

  useEffect(() => {
    if (view !== 'home' || returnTo.current === null) return
    ;(returnTo.current === 'settings' ? settingsButton : runButton).current?.focus()
    returnTo.current = null
  }, [view])

  // Goes back to the title's main view and puts focus back on the button that opened the side view.
  function back(from: 'settings' | 'difficulty') {
    returnTo.current = from
    setView('home')
  }

  return (
    <Sheet className="title" aria-labelledby="title-heading">
      <h1 id="title-heading" tabIndex={-1}>
        Debug Dungeon
      </h1>
      {view === 'settings' && <SettingsPanel onDone={() => back('settings')} />}
      {view === 'difficulty' && <DifficultyPick onBack={() => back('difficulty')} />}
      {view === 'home' && (
        <div className="stack">
          <p className="lede">
            {veteran
              ? 'Back at The Repo. The bugs moved things around while you were out.'
              : "It's your first day as an intern, and the codebase is crawling with bugs. A little Python will sort them out."}
          </p>
          {state.save.bankedBounty > 0 && <p className="meta">Bug Bounty banked: {state.save.bankedBounty}</p>}
          <div className="actions">
            {veteran ? (
              <>
                <Button ref={runButton} variant="accent" onClick={() => setView('difficulty')}>
                  New run
                </Button>
                <Button variant="quiet" onClick={() => dispatch({ type: 'startTutorial' })}>
                  Play the first day again
                </Button>
              </>
            ) : (
              <>
                <Button variant="accent" onClick={() => dispatch({ type: 'startTutorial' })}>
                  Start your first day
                </Button>
                <Button ref={runButton} variant="quiet" onClick={() => setView('difficulty')}>
                  Skip the tutorial
                </Button>
              </>
            )}
            <Button ref={settingsButton} variant="plain" onClick={() => setView('settings')}>
              Settings
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
