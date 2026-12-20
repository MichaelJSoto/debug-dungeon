/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.9
 * Intent: The typed round screen: the challenge in the speaker's voice, the Python editor, Run code, the test list with what went in, what was expected and what came out, hints, and every state the design asks for (booting, running, loop stopped, Python error, failed to load, long output).
 * Decision: The screen keeps its own small phase (editing, running, revealing, passed, failed to load) and only tells the game flow about a round once its tests have ticked in, so damage lands when the player sees why. A pass waits on the player's Continue or Next challenge, so a winning list is never whisked away. A run that rejects, or a runner that never loaded, is the interpreter's fault, not the player's, so it costs no HP and offers Try again. A ref guards Run code so a double press sends one run. The cost of a miss sits beside Run code, taken from the challenge itself, so the player knows it before pressing and the number can't drift from the rules. Checks left counts a pass as soon as it shows, even though the game flow only hears of it on Continue. In the tutorial and its boss room, the senior dev note sits under the header, above the challenge, never over Run code. When the runner failed because a newer version is online, the new version note above the screen takes the place of the failed-to-load note. In a browser that can't run Python the unsupported note shows instead of booting, and Run code stays disabled and costs nothing; Pass on this room takes the accent there (Run code goes plain beside it), with a line saying a pass pays and proves nothing, in place of the miss cost, and Run code is described by the unsupported note so a screen reader hears why it does nothing. A runner that failed to load is not that browser: it keeps Try again and never offers the pass. Each test row plays a pass or fail sound as it ticks in, one sound for each tick (with reduced motion every row shows at once, so one sound says whether they all passed). Version 1.7 (stage 5, Task 8): the cost beside Run code is the fight's missCost, so it follows the Memory Leak's rise (5, then 7, then 9), and in the leak's room it adds how much each miss raises it. The leak's room shows its sketch just above the test list with the water raised a level for each miss, and after a miss the words "The leak rises: the next miss costs N" beside it; the water moves only when the round is settled, the same moment the HP drops. The round's spoken summary ends with the same line, so a screen reader hears the new cost when a miss lands. Version 1.8 (stage 5): the leak's sketch loads lazily, only in the Memory Leak's fight, so no other typed room (the tutorial's included) downloads Rough.js; the words "The leak rises: the next miss costs N" live here, outside the lazy part, so they show at once and never wait on the sketch, and a box of the sketch's size holds its place while it loads. When a miss loses the fight, the spoken summary leaves out the leak's next cost, since there is no next miss. Version 1.9 (stage 5, Task 10): the Rubber Duck. After a run that failed a test or a rule or stopped on an error (never a timeout or a blocked import, which have their own words), Ask the duck shows under the round's own note as a plain button, so Run code keeps the one accent, with the count beside it ("2 left") as its description; with no ducks it stays in view, off, with the reason in words, and a press only says the reason again. It stays off while a run is on its way and goes once the next run's tests tick in. The screen keeps the code each run was sent with beside its result, so the Duck quotes the line that failed even after the player edits; a result the screen didn't run itself (a run continued after a reload) has no code here, so the button stays hidden until the next run rather than quote the wrong code. Pressing it spends a duck through the game flow and opens the Duck's note, a lazy part fetched as soon as the button shows, so it usually opens at once; while it loads a stand-in says the duck is reading your code, a failed load says so with Try again, and focus moves to the note, since the button that had it is gone. The note stays until the next run starts. In the tutorial's first typed room, the senior dev's gift note sits under the lesson note and says what the duck is for.
 */
import { Suspense, lazy, useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ComponentProps, ComponentType } from 'react'
import { PYTHON_CHALLENGES } from '../challenges/python/index.ts'
import { TYPED_BUGS } from '../core/bugs.ts'
import { DUCK_PRICE } from '../core/rewards.ts'
import { starterCode } from '../core/starterCode.ts'
import { FULL_HINT_COST, applyRound, checksLeft, missCost, missRise } from '../core/typedFight.ts'
import type { TypedFightState } from '../core/typedFight.ts'
import { useGame } from '../app/GameProvider.tsx'
import { useUpdateCheck } from '../app/useUpdateCheck.ts'
import { UNSUPPORTED_NOTE } from '../app/support.ts'
import { useRunner } from '../app/RunnerProvider.tsx'
import { useSound } from '../app/SoundProvider.tsx'
import type { RoundResult } from '../runner/types.ts'
import { Button } from '../ui/Button.tsx'
import { announce } from '../ui/LiveRegion.tsx'
import { LoadBoundary, loadFailed } from '../ui/LoadBoundary.tsx'
import { StickyNote } from '../ui/StickyNote.tsx'
import { DevNote } from './tutorial/DevNote.tsx'
import { CodeEditor } from './typed/CodeEditor.tsx'
import { CodeKeys, useCoarsePointer } from './typed/CodeKeys.tsx'
import { TestList, rowCount } from './typed/TestList.tsx'
import type { EditorHandle } from './typed/editorTypes.ts'
import { arrivedDuckNote, loadDuckNote } from './typed/loadDuckNote.ts'
import type { DuckNoteModule } from './typed/loadDuckNote.ts'

/** How long each test takes to tick in, in milliseconds. */
export const TICK_MS = 150

/** The most printed lines shown before the rest is cut. */
export const OUTPUT_LINES = 20

/** The note shown while Pyodide loads. */
export const BOOTING_NOTE = 'Booting up the interpreter...'

/** The note shown when the interpreter failed to load or a run never came back. */
export const FAILED_NOTE = "The Python interpreter didn't load, so your code didn't run. You lost no HP."

/** The button that passes a typed room in a browser that can't run Python. */
export const PASS_BUTTON = 'Pass on this room'

/** What a pass costs and gives, beside the button. */
export const PASS_TIP = 'A pass pays no Bug Bounty and proves nothing.'

/** The tip under the editor. */
export const EDITOR_TIP = 'In the editor, Tab indents. Press Escape, then Tab, to move on.'

/** The Rubber Duck's button. */
export const ASK_DUCK = 'Ask the duck'

/** Why Ask the duck is off when the run has no ducks left. */
export const NO_DUCKS = `No ducks left. The shop sells them for ${DUCK_PRICE} Bug Bounty.`

/** The stand-in while the Duck's note loads. */
export const DUCK_WAIT = 'The duck is reading your code...'

/** What shows when the Duck's note failed to download. */
export const DUCK_FAILED = "The duck's note didn't load."

/** What shows when the Duck's note broke while showing. */
export const DUCK_CRASHED = "The duck's note couldn't be shown."

/** The gift note's own name, apart from the lesson note above it. */
export const DUCK_GIFT_LABEL = 'Note from the senior dev about your rubber duck'

/** The Memory Leak's sketch, loaded only when its fight opens, so other typed rooms never download Rough.js. */
const LeakSketch = lazy(() => import('./typed/LeakSketch.tsx').then((m) => ({ default: m.LeakSketch })))

/** Where the screen is in a round. */
type Phase =
  | { kind: 'editing' }
  | { kind: 'running' }
  | { kind: 'revealing'; result: RoundResult; at: number; shown: number }
  | { kind: 'passed'; result: RoundResult; at: number }
  | { kind: 'failedToLoad' }

/** A run the screen sent itself: its result and the code it was sent with. */
interface SentRun {
  result: RoundResult
  code: string
}

// Picks the Duck's note: the part itself if it has arrived, otherwise React.lazy over its load, with a failed load marked as one.
function pickDuckNote(): ComponentType<ComponentProps<DuckNoteModule['default']>> {
  return arrivedDuckNote()?.default ?? lazy(() => loadDuckNote().catch(loadFailed))
}

// Says the duck is reading the code while its note loads, taking focus when the note was just asked for.
function DuckWait({ focus }: { focus: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null)
  // Takes focus from the button that went away.
  useEffect(() => {
    if (focus) ref.current?.focus()
  }, [focus])
  return (
    <p ref={ref} tabIndex={-1} className="note note-info duck-wait">
      {DUCK_WAIT}
    </p>
  )
}

// Says whether the page asks for reduced motion.
function reducedMotion(): boolean {
  return document.documentElement.dataset.motion === 'reduced'
}

// Writes the error's headline: its real name, and its line when Python gave one.
function errorHeadline(error: NonNullable<RoundResult['error']>): string {
  return error.line === null ? error.name : `${error.name} on line ${error.line}`
}

// Sums up a finished round in one sentence for the live region.
function summary(result: RoundResult): string {
  if (result.status === 'passed') return 'Every check passed.'
  if (result.error && result.status !== 'failed') return result.status === 'error' ? `${errorHeadline(result.error)}. ${result.error.plain}` : result.error.plain
  const total = rowCount(result)
  const passed = result.tests.filter((t) => t.passed).length + result.behavior.filter((b) => b.passed).length
  return `${passed} of ${total} checks passed.`
}

// Says what a miss costs, beside Run code: the cost now, and in a fight whose cost rises, how much each miss adds.
function missWords(typed: TypedFightState): string {
  const rise = missRise(typed)
  return rise > 0 ? `A miss costs ${missCost(typed)} HP, and each miss adds ${rise} HP to the next one.` : `A miss costs ${missCost(typed)} HP.`
}

// Shows what the code printed, cut to the first 20 lines with a note when longer.
function Output({ stdout }: { stdout: string }) {
  const lines = stdout.replace(/\n$/, '').split('\n')
  const cut = lines.length > OUTPUT_LINES
  return (
    <section className="output" aria-label="What your code printed">
      <h3>What your code printed</h3>
      <pre>{(cut ? lines.slice(0, OUTPUT_LINES) : lines).join('\n')}</pre>
      {cut && <p className="meta">Showing the first {OUTPUT_LINES} lines</p>}
    </section>
  )
}

// Shows the round's error, timeout or blocked line, if it has one.
function RoundProblem({ result }: { result: RoundResult }) {
  if (!result.error || result.status === 'failed' || result.status === 'passed') return null
  if (result.status === 'error') {
    return (
      <StickyNote tone="info">
        <strong className="error-name">{errorHeadline(result.error)}</strong>
        <span className="error-plain">{result.error.plain}</span>
      </StickyNote>
    )
  }
  return <StickyNote tone="info">{result.error.plain}</StickyNote>
}

// Renders the typed round.
export function TypedScreen() {
  const { state, dispatch } = useGame()
  const runner = useRunner()
  const update = useUpdateCheck()
  const typed = state.typed!
  const run = state.run!
  const challengeId = typed.challengeIds[typed.index]
  const challenge = PYTHON_CHALLENGES[challengeId]
  const total = typed.challengeIds.length
  const [code, setCode] = useState(() => starterCode(challenge))
  const [phase, setPhase] = useState<Phase>({ kind: 'editing' })
  const [sent, setSent] = useState<SentRun | null>(null)
  const [duckPressed, setDuckPressed] = useState(false)
  const [duckTry, setDuckTry] = useState(0)
  const [DuckNoteView, setDuckNoteView] = useState(pickDuckNote)
  const busy = useRef(false)
  const sound = useSound()
  const heard = useRef(0)
  const editorRef = useRef<EditorHandle | null>(null)
  const challengeHeading = useRef<HTMLHeadingElement>(null)
  const shownChallenge = useRef(challengeId)
  const tipId = useId()
  const missId = `${tipId}-miss`
  const unsupportedId = `${tipId}-unsupported`
  const duckCountId = `${tipId}-ducks`
  const coarse = useCoarsePointer()
  const speakerName = typed.speaker === 'seniorDev' ? 'Note from the senior dev' : TYPED_BUGS[typed.speaker as keyof typeof TYPED_BUGS].name
  const intro = typed.speaker === 'seniorDev' ? null : TYPED_BUGS[typed.speaker as keyof typeof TYPED_BUGS].intro

  // Starts the speed clock when the room opens.
  useEffect(() => {
    dispatch({ type: 'typedStart', nowMs: Date.now() })
  }, [dispatch])

  // On a new challenge: fresh starter code and focus on its heading.
  useEffect(() => {
    if (shownChallenge.current === challengeId) return
    shownChallenge.current = challengeId
    setCode(starterCode(PYTHON_CHALLENGES[challengeId]))
    challengeHeading.current?.focus()
  }, [challengeId])

  // Tells the game flow about a round once its tests have ticked in, and goes back to editing.
  const settle = useCallback(
    (result: RoundResult, at: number) => {
      busy.current = false
      setPhase({ kind: 'editing' })
      dispatch({ type: 'typedResult', result, nowMs: at })
    },
    [dispatch],
  )

  // Ticks the tests in one by one with a pass or fail sound, then settles a failed round or waits on the player for a pass.
  useEffect(() => {
    if (phase.kind !== 'revealing') return
    const rows = rowCount(phase.result)
    if (phase.shown === 0) heard.current = 0
    if (phase.shown > heard.current) {
      const passes = [...phase.result.tests, ...phase.result.behavior].slice(heard.current, phase.shown)
      heard.current = phase.shown
      sound(passes.every((row) => row.passed) ? 'testPass' : 'testFail')
    }
    if (phase.shown >= rows) {
      const after = applyRound(typed, phase.result, phase.at).state
      const rises = phase.result.status !== 'passed' && missRise(typed) > 0 && after.status !== 'lost'
      announce(rises ? `${summary(phase.result)} The leak rises: the next miss costs ${missCost(after)}.` : summary(phase.result))
      if (phase.result.status === 'passed') setPhase({ kind: 'passed', result: phase.result, at: phase.at })
      else settle(phase.result, phase.at)
      return
    }
    const step = reducedMotion() ? rows : phase.shown + 1
    const timer = window.setTimeout(() => setPhase({ ...phase, shown: step }), reducedMotion() ? 0 : TICK_MS)
    return () => window.clearTimeout(timer)
  }, [phase, settle, sound, typed])

  // Sends the code to the runner; a second press while it runs does nothing.
  const runCode = useCallback(() => {
    if (runner.status === 'unsupported') return announce(UNSUPPORTED_NOTE)
    if (busy.current) return
    busy.current = true
    setPhase({ kind: 'running' })
    setDuckPressed(false)
    announce('Running your code.')
    const sentCode = code
    runner.run(challengeId, sentCode).then(
      (result) => {
        setSent({ result, code: sentCode })
        setPhase({ kind: 'revealing', result, at: Date.now(), shown: 0 })
      },
      () => {
        busy.current = false
        setPhase({ kind: 'failedToLoad' })
        announce(FAILED_NOTE)
      },
    )
  }, [runner, challengeId, code])

  // Restarts the runner after a failed load.
  const tryAgain = useCallback(() => {
    setPhase({ kind: 'editing' })
    runner.retry()
  }, [runner])

  // Opens the full hint, or says why it cannot be opened.
  const fullHint = useCallback(() => {
    if (run.bounty < FULL_HINT_COST) return announce(`Needs ${FULL_HINT_COST} Bug Bounty.`)
    dispatch({ type: 'useHint', kind: 'full' })
  }, [run.bounty, dispatch])

  // Spends a duck on the failed run and opens its note, or says why it can't.
  const askDuck = useCallback(() => {
    if (phase.kind !== 'editing') return
    if (run.ducks <= 0) return announce(NO_DUCKS)
    setDuckPressed(true)
    dispatch({ type: 'askDuck' })
  }, [phase.kind, run.ducks, dispatch])

  // Loads the Duck's note again after a failed load.
  const retryDuck = useCallback(() => {
    setDuckNoteView(pickDuckNote)
    setDuckTry((n) => n + 1)
  }, [])

  const last = typed.last
  const duckRun =
    sent !== null && last !== null && sent.result === last && typed.status === 'playing' && (last.status === 'failed' || last.status === 'error') ? sent : null
  const askShown = duckRun !== null && !typed.duckAsked && (phase.kind === 'editing' || phase.kind === 'running')
  const noteShown = duckRun !== null && typed.duckAsked && phase.kind === 'editing'
  const firstTypedRoom = state.tutorial ? state.floor?.rooms.find((room) => room.kind === 'typed')?.id : undefined

  // Starts fetching the Duck's note as soon as its button shows, so a press usually opens it at once.
  useEffect(() => {
    if (askShown) loadDuckNote().catch(() => undefined)
  }, [askShown])

  const unsupported = runner.status === 'unsupported'
  const locked = phase.kind === 'running' || phase.kind === 'revealing' || phase.kind === 'passed'
  const showing =
    phase.kind === 'revealing' || phase.kind === 'passed'
      ? { result: phase.result, shown: phase.kind === 'passed' ? rowCount(phase.result) : phase.shown, final: phase.kind === 'passed' }
      : typed.attempts > 0 && typed.last !== null
        ? { result: typed.last, shown: rowCount(typed.last), final: true }
        : null
  const failedToLoad = phase.kind === 'failedToLoad' || runner.status === 'failed'
  const syntaxOpen = run.difficulty === 'beginner' || typed.hints.syntax
  const short = run.bounty < FULL_HINT_COST
  const left = checksLeft(phase.kind === 'passed' ? applyRound(typed, phase.result, phase.at).state : typed)

  return (
    <div className={coarse ? 'typed has-keys' : 'typed'}>
      <header className="typed-header">
        <h1 tabIndex={-1}>{speakerName}</h1>
        {intro && <p className="lede">{intro}</p>}
        <div className="typed-numbers">
          <p className="hp-line">
            HP {run.hp} of {run.maxHp}
          </p>
          <p>Bug Bounty {run.bounty}</p>
          <p className="checks-left">
            Checks left: {left}
            <span className="check-marks" aria-hidden="true">
              {Array.from({ length: left }, (_, i) => (
                <span key={i} className="check-mark" />
              ))}
            </span>
          </p>
        </div>
      </header>

      {state.tutorial && state.roomId !== null && <DevNote key={state.roomId} roomId={state.roomId} />}
      {state.roomId !== null && state.roomId === firstTypedRoom && <DevNote key={`${state.roomId}-duck`} roomId="tut-duck" label={DUCK_GIFT_LABEL} />}

      <section className="challenge" aria-labelledby={`${tipId}-challenge`}>
        <h2 id={`${tipId}-challenge`} ref={challengeHeading} tabIndex={-1}>
          Challenge {typed.index + 1} of {total}
        </h2>
        <p className="prompt">{challenge.prompt}</p>

        <div className="hints">
          {syntaxOpen ? (
            <section className="hint" aria-label="Syntax hint">
              <p>
                <strong>Syntax hint:</strong> {challenge.hints.syntax}
              </p>
            </section>
          ) : (
            <Button variant="plain" onClick={() => dispatch({ type: 'useHint', kind: 'syntax' })}>
              Syntax hint
            </Button>
          )}
          {typed.hints.full ? (
            <section className="hint" aria-label="Full hint">
              <p>
                <strong>Full hint:</strong> {challenge.hints.full}
              </p>
            </section>
          ) : (
            <Button variant="quiet" aria-disabled={short || undefined} onClick={fullHint}>
              Full hint ({FULL_HINT_COST} Bug Bounty)
              {short && (
                <>
                  {' '}
                  <span className="hint-needs">Needs {FULL_HINT_COST} Bug Bounty</span>
                </>
              )}
            </Button>
          )}
        </div>
      </section>

      {runner.status === 'loading' && !failedToLoad && <StickyNote tone="info">{BOOTING_NOTE}</StickyNote>}
      {unsupported && (
        <StickyNote tone="warn" id={unsupportedId}>
          {UNSUPPORTED_NOTE}
        </StickyNote>
      )}
      {failedToLoad && update.status !== 'newer' && (
        <StickyNote tone="warn">
          {FAILED_NOTE}{' '}
          <Button variant="plain" onClick={tryAgain}>
            Try again
          </Button>
        </StickyNote>
      )}

      <div className="editor-box" data-locked={locked || undefined}>
        <CodeEditor value={code} onChange={setCode} disabled={locked} label="Your Python" describedBy={tipId} editorRef={editorRef} />
        <p id={tipId} className="meta editor-tip">
          {EDITOR_TIP}
        </p>
      </div>

      <div className="run-row">
        {unsupported && (
          <Button variant="accent" aria-describedby={missId} onClick={() => dispatch({ type: 'passRoom' })}>
            {PASS_BUTTON}
          </Button>
        )}
        {phase.kind === 'passed' ? (
          <Button variant="accent" onClick={() => settle(phase.result, phase.at)}>
            {typed.index + 1 < total ? 'Next challenge' : 'Continue'}
          </Button>
        ) : (
          <Button
            variant={unsupported ? 'plain' : 'accent'}
            aria-disabled={locked || unsupported || undefined}
            aria-describedby={unsupported ? unsupportedId : missId}
            onClick={runCode}
          >
            Run code
          </Button>
        )}
        {phase.kind === 'running' && <span className="meta">Running your code...</span>}
        {phase.kind !== 'running' && phase.kind !== 'passed' && (
          <span id={missId} className="meta">
            {unsupported ? PASS_TIP : missWords(typed)}
          </span>
        )}
      </div>

      {missRise(typed) > 0 && (
        <div className="leak">
          <Suspense fallback={<span className="leak-sketch-wait" aria-hidden="true" />}>
            <LeakSketch misses={typed.misses} />
          </Suspense>
          {typed.misses > 0 && <p className="leak-words">The leak rises: the next miss costs {missCost(typed)}</p>}
        </div>
      )}

      {showing && (
        <div className="results">
          {showing.final && <RoundProblem result={showing.result} />}
          {askShown && (
            <div className="duck-ask">
              <Button
                variant="plain"
                aria-disabled={phase.kind === 'running' || run.ducks <= 0 || undefined}
                aria-describedby={duckCountId}
                onClick={askDuck}
              >
                {ASK_DUCK}
              </Button>
              <span id={duckCountId} className="meta">
                {run.ducks > 0 ? `${run.ducks} left` : NO_DUCKS}
              </span>
            </div>
          )}
          {noteShown && (
            <LoadBoundary
              key={duckTry}
              onError={update.check}
              fallback={
                <StickyNote tone="warn">
                  {DUCK_FAILED}{' '}
                  <Button variant="plain" onClick={retryDuck}>
                    Try again
                  </Button>
                </StickyNote>
              }
              crashed={<StickyNote tone="warn">{DUCK_CRASHED}</StickyNote>}
            >
              <Suspense fallback={<DuckWait focus={duckPressed} />}>
                <DuckNoteView result={duckRun.result} code={duckRun.code} challenge={challenge} focusOnOpen={duckPressed} />
              </Suspense>
            </LoadBoundary>
          )}
          <TestList result={showing.result} challenge={challenge} shown={showing.shown} />
          {showing.final && showing.result.stdout.trim() !== '' && <Output stdout={showing.result.stdout} />}
        </div>
      )}

      {coarse && <CodeKeys onInsert={(text) => editorRef.current?.insert(text)} />}
    </div>
  )
}
