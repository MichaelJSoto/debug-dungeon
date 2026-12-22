/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 3.9
 * Intent: The typed round screen: the challenge in the speaker's voice, the Python editor, Run code, the test list with what went in, what was expected and what came out, hints, and every state the design asks for (booting, running, loop stopped, Python error, failed to load, long output).
 * Decision: The screen keeps its own small phase (editing, running, revealing, passed, failed to load) and only tells the game flow about a round once its tests have ticked in, so damage lands when the player sees why. A pass waits on the player's Continue or Next challenge, so a winning list is never whisked away. A run that rejects, or a runner that never loaded, is the interpreter's fault, not the player's, so it costs no HP and offers Try again. A ref guards Run code so a double press sends one run. The cost of a miss sits beside Run code, taken from the challenge itself, so the player knows it before pressing and the number can't drift from the rules. Checks left counts a pass as soon as it shows, even though the game flow only hears of it on Continue. In the tutorial and its boss room, the senior dev note sits under the header, above the challenge, never over Run code. When the runner failed because a newer version is online, the new version note above the screen takes the place of the failed-to-load note. In a browser that can't run Python the unsupported note shows instead of booting, and Run code stays disabled and costs nothing; Pass on this room takes the accent there (Run code goes plain beside it), with a line saying a pass pays and proves nothing, in place of the miss cost, and Run code is described by the unsupported note so a screen reader hears why it does nothing. A runner that failed to load is not that browser: it keeps Try again and never offers the pass. Each test row plays a pass or fail sound as it ticks in, one sound for each tick (with reduced motion every row shows at once, so one sound says whether they all passed). Version 1.7 (stage 5, Task 8): the cost beside Run code is the fight's missCost, so it follows the Memory Leak's rise (4, then 5, then 6), and in the leak's room it adds how much each miss raises it. The leak's room shows its sketch just above the test list with the water raised a level for each miss, and after a miss the words "The leak rises: the next miss costs N" beside it; the water moves only when the round is settled, the same moment the HP drops. The round's spoken summary ends with the same line, so a screen reader hears the new cost when a miss lands. Version 1.8 (stage 5): the leak's sketch loads lazily, only in the Memory Leak's fight, so no other typed room (the tutorial's included) downloads Rough.js; the words "The leak rises: the next miss costs N" live here, outside the lazy part, so they show at once and never wait on the sketch, and a box of the sketch's size holds its place while it loads. When a miss loses the fight, the spoken summary leaves out the leak's next cost, since there is no next miss. Version 1.9 (stage 5, Task 10): the Rubber Duck. After a run that failed a test or a rule or stopped on an error (never a timeout or a blocked import, which have their own words), Ask the duck shows under the round's own note as a plain button, so Run code keeps the one accent, with the count beside it ("2 left") as its description; with no ducks it stays in view, off, with the reason in words, and a press only says the reason again. It stays off while a run is on its way and goes once the next run's tests tick in. The screen keeps the code each run was sent with beside its result, so the Duck quotes the line that failed even after the player edits; a result the screen didn't run itself (a run continued after a reload) has no code here, so the button stays hidden until the next run rather than quote the wrong code. Pressing it spends a duck through the game flow and opens the Duck's note, a lazy part fetched as soon as the button shows, so it usually opens at once; while it loads a stand-in says the duck is reading your code, a failed load says so with Try again, and focus moves to the note, since the button that had it is gone. The note stays until the next run starts. In the tutorial's first typed room, the senior dev's gift note sits under the lesson note and says what the duck is for. Version 2.0 (stage 5, Task 10 fix): the note survives a reload. askDuck carries the code the failed run was sent with and the typed fight keeps it, so the note is drawn from the game state (the round's last result and that code) whenever the duck was asked about it; the screen's own record of the code it sent only decides whether Ask shows before the first ask, and an ask from an older log with no code shows no note. A press loads the note's part first and spends the duck only once it has arrived, so a failed download keeps the button, says so and spends nothing; a press made stale by a new run spends nothing either. A note part that has arrived renders straight away, never through a fresh lazy wrapper, so the first open moves focus once, to the note's heading. A failed load after a reload says so; after Try again, focus goes to the stand-in and, if the load fails again, to the new Try again, and a note that broke after a press takes focus itself, so focus never drops to the page. The note's part is fetched ahead only when the run has a duck to spend. Version 2.1 (stage 5, Task 10 fix round 2): the note's component is held in state and changes only when a press succeeds (to the part that arrived) or Try again asks again (to a fresh lazy wrapper), never on an ordinary render, so a keystroke in the editor never swaps the lazy wrapper for the part and remounts the note, which would steal focus or drop it to the page. The heading takes focus once per open: the note says when it has, and the screen stops asking. A press whose load fails after a new Run code says nothing, as a stale press that loads spends nothing. Version 2.2 (stage 5, Task 11): on a touch screen the screen sets --keyboard-inset from the visual viewport, so Run code's sticky row and the code keys row both rise above an open on-screen keyboard, the way the code keys alone did before. Version 2.3 (stage 5, Task 10 fix round 3): the gift note's name is "Senior dev's note about your rubber duck", which does not contain the lesson note's name "Note from the senior dev" at all, so a screen reader's list of landmarks tells the two apart from the first word, and a search by name that matches part of a name (as a browser test's does) finds one note, not both. Version 2.4 (stage 5, Task 12 fix round 1): the Leak's tuned numbers read 4, then 5, then 6 in the note above; the screen still takes every cost from missCost, so nothing it draws changed. Version 2.5 (stage 5, final fix): the leak's sketch sits in a LoadBoundary of its own whose stand-ins, for a failed load and for a crash, are the box that holds its place, so a sketch that fails to load leaves the box and the rest of the room (the leak's words, the editor, the test list) works on, instead of the whole screen turning into "This screen didn't load". The sketch is decoration and the words carry the meaning, so its failure asks for no update check. The lazy wrapper is made once per mount of the screen, not once for the whole app, because React.lazy remembers a failed load; a later room asks the network again, and a sketch that has arrived is drawn straight away. Version 2.6 (stage 5): with no ducks left, Ask the duck looked exactly like a button that works, and only the line beside it said otherwise; it now also carries duck-out, which draws it dashed and soft like the Repo's off Buy, so it reads as off at a glance. It stays in view rather than hiding, so a player who runs out still learns the shop sells more. The brief off state while a run is on its way keeps the plain look, since ducks are left. Version 2.7 (stage 6, Task 1): the full hint reads its price from the run, so a new Beginner run's button says Full hint (free on Beginner) and is never turned off for want of Bug Bounty, while Student, and a Beginner run carried over from before the hint was free, keep Full hint (10 Bug Bounty) and its Needs line. Version 2.8 (stage 6, Task 5): the senior dev's walkthroughs. On Beginner a plain Walk me through it sits with the hint buttons, so Run code keeps the one accent, and opens the round's tier at the part its rule checks; the panel sits in the page's flow under the header (and under the first day's notes) and above the challenge, never over the editor or Run code. Whether it opens by itself is asked once per round, of the save as it stood when the round began: an untaught tier opens, or switches the panel, even after Got it, and a taught one leaves the panel as the player left it. A panel that opened by itself leaves focus alone; a press puts focus on its heading, and since each press mounts the panel afresh, a press while it shows starts it over and takes focus to the heading again. Got it always hands focus to Walk me through it, which on Beginner is always there, so focus never drops to the page. Every tier the panel shows is remembered in the save through walkthroughSeen (tier 7 whatever part shows, and the round's tier once Basics leads on to it), which is not a run move and never touches the hints, so a walkthrough never costs the no-hints bonus. Basics leads on to the round's tier whenever it shows, and the Other walkthroughs row stops at the round's tier. The panel and its words load with this screen, which is itself a lazy part, so the first screen never carries them. Student has neither the button nor the panel. Version 2.9 (stage 6, Task 5 fix round 1): walkthroughs start after the first day. The first day runs on Beginner, but its senior dev notes do that teaching, so inside it there is no Walk me through it and no panel; the rule that opens one by itself already stays shut there. Version 3.0 (stage 6, Task 7): while a run is on its way, the words beside Ask the duck read "Wait for the run to finish." in place of the count, so the off button is described by why in words, the way the unsupported note describes Run code, and a press says the same; with no ducks left the no-ducks line still wins, since waiting won't help. A Duck note that showed and then broke on a later redraw hands focus to its stand-in when focus was inside the note and dropped to the page as it went; focus anywhere else, such as the editor, stays where it is. Version 3.1 (stage 6, Task 11): the screen audit found a run's results landing under the first screen on a phone with nothing in view changing, and notes stacking above the challenge. As a run's results start to tick in, the page now brings them up to the top of the screen when they would start in the lower quarter of the screen or under it, leaving focus on Run code (instantly under reduced motion). The first typed room's gift note waits for its first failed run and sits beside Ask the duck, where it explains the button the player can now press, instead of above the challenge. A walkthrough that opened by itself starts with a quiet Skip to the challenge, which moves focus to the challenge heading and leaves the panel open above it; one the player opened has no Skip. A miss that takes the last HP leaves the screen on that round, its result in view, with Continue in Run code's place, as a pass has, and a line saying the miss took the last HP; Continue ends the run. The editor stays locked and the leak's next cost goes, since there is no next miss. Version 3.2 (stage 6, Task 11 fix round 1): a screen reader now hears that the run is over: the losing round's spoken summary ends with the last HP line, and that line describes Continue, which keeps focus where Run code was. The Syntax hint and Full hint buttons go on a lost round, since nothing more can be played and the game flow refuses them; a hint already open stays, and so does Walk me through it, which still teaches. The gift note shows beside Ask the duck in any first-day typed room while the free duck is unspent, not only the first room, so a player who passes the first room first try and fails first in a later one still learns what the duck is for. Version 3.3 (stage 6, Task 11): the screen audit's medium findings. A first-day typed room is headed Type some Python, which says what the player does there (the senior dev's note keeps its own name). The count beside the dots reads Tests to pass, and the dots are ink, so they no longer read as lives. The cost beside Run code warns when one more miss would end the run (A miss costs 5 HP, and you have 5 left.), and a timeout or a blocked import says it counted as a miss and what it cost, the cost of the miss that was charged. The full hint names its price as every other price is named, Full hint (0 Bug Bounty) on a new Beginner run, and in a room that pays a no-hints bonus a soft line under the hint buttons, which also describes the button, says opening it ends that bonus; the rule itself is unchanged. The code the player types is kept as the round's draft for the tab, and a round that has a result starts from it, so a reload never leaves a result under an empty editor. Version 3.4 (stage 6, Task 11): the syntax and full hints are drawn through CodeText, so their code is set as code and never wraps in the middle of an expression. Version 3.5 (stage 6, Task 11 fix round 1): the round's spoken summary counts tests (2 of 3 tests passed., Every test passed.), the word Tests to pass uses above the dots, so what is heard and what is seen agree. A timeout or a blocked import says the HP it really took, from the round's hpLost, so a miss that takes the last 4 HP says 4 HP, not the full cost. Version 3.6 (stage 6, Task 11 fix round 4): a run whose full hint costs nothing names it Full hint (free on Beginner), the words the approved design gives it, in place of Full hint (0 Bug Bounty); a run that pays for it still reads Full hint (10 Bug Bounty), and the soft line about the no-hints bonus stays, so free never reads as costing nothing at all. Version 3.7 (stage 6): on a laptop a run's results could start high enough to count as in view and still end under the screen, and Ask the duck then pushed the tests off it altogether, so a miss showed no test at all. Once the last test has ticked in, the page now moves just enough to show the results. When Continue is waiting and can't stay on screen with them, the page stays put; a miss always moves, since in a first-day room the duck's gift note leaves no room for the tests and Run code together, and what went wrong matters more. The scroll itself lives in src/ui/motion.ts, which the Duck's note shares. Version 3.8 (stage 6): the speed bonus clock leaves out the time a run waits for a fresh Python, which is the game's work and takes longest on a slow phone. The waits add up over the whole room and are never set back, since the next challenge's clock starts from the last one's shortened time. Only the time handed to the game changes, so its rules and saved runs stay as they were. Version 3.9 (stage 7): a run's problem note has its own look, since a Python error once wore the same strip as a tip; the booting note shows only while Python first loads; the Tab tip goes once a round is passed or lost but keeps its line, so Continue lands where Run code was; both hint buttons are plain; the duck count names what it counts, and the first day, which has no shop, says when more ducks come.
 */
import { Suspense, lazy, useCallback, useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, ComponentProps, ComponentType } from 'react'
import { PYTHON_CHALLENGES } from '../challenges/python/index.ts'
import { TYPED_BUGS } from '../core/bugs.ts'
import { DUCK_PRICE } from '../core/rewards.ts'
import { BONUS_REWARD } from '../core/run.ts'
import { starterCode } from '../core/starterCode.ts'
import { applyRound, checksLeft, missCost, missRise } from '../core/typedFight.ts'
import { autoOpenTier, openingPart } from '../core/walkthroughRule.ts'
import type { TypedFightState } from '../core/typedFight.ts'
import { TUTORIAL_DUCKS } from '../game/flow.ts'
import { useGame } from '../app/GameProvider.tsx'
import { useUpdateCheck } from '../app/useUpdateCheck.ts'
import { UNSUPPORTED_NOTE } from '../app/support.ts'
import { useRunner } from '../app/RunnerProvider.tsx'
import { useSound } from '../app/SoundProvider.tsx'
import type { RoundResult } from '../runner/types.ts'
import { Button } from '../ui/Button.tsx'
import { CodeText } from '../ui/CodeText.tsx'
import { announce } from '../ui/LiveRegion.tsx'
import { LoadBoundary, loadFailed } from '../ui/LoadBoundary.tsx'
import { StickyNote } from '../ui/StickyNote.tsx'
import { DevNote } from './tutorial/DevNote.tsx'
import { CodeEditor } from './typed/CodeEditor.tsx'
import { CodeKeys, useCoarsePointer, useKeyboardInset } from './typed/CodeKeys.tsx'
import { draftRound, readDraft, writeDraft } from './typed/draft.ts'
import { bringIntoView, reducedMotion, visibleBottom } from '../ui/motion.ts'
import { TestList, rowCount } from './typed/TestList.tsx'
import { WalkthroughNote } from './typed/WalkthroughNote.tsx'
import type { EditorHandle } from './typed/editorTypes.ts'
import { arrivedDuckNote, loadDuckNote } from './typed/loadDuckNote.ts'
import type { DuckNoteModule } from './typed/loadDuckNote.ts'

/** How long each test takes to tick in, in milliseconds. */
export const TICK_MS = 150

/** The most printed lines shown before the rest is cut. */
export const OUTPUT_LINES = 20

/** The note shown while Python loads for the first time. */
export const BOOTING_NOTE = 'Starting Python...'

/** The note shown when Python failed to load or a run never came back. */
export const FAILED_NOTE = "Python didn't load, so your code didn't run. You lost no HP."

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

/** The same on the first day, which has no shop. */
export const NO_DUCKS_TODAY = 'No ducks left today. After your first day, the shop sells more.'

/** Why Ask the duck is off while a run is on its way. */
export const DUCK_RUN_WAIT = 'Wait for the run to finish.'

/** The stand-in while the Duck's note loads. */
export const DUCK_WAIT = 'The duck is reading your code...'

/** What shows when the Duck's note failed to download. */
export const DUCK_FAILED = "The duck's note didn't load."

/** What shows when the Duck's note broke while showing. */
export const DUCK_CRASHED = "The duck's note couldn't be shown."

/** What a press of Ask the duck says when the note's part failed to download, so no duck was spent. */
export const DUCK_ASK_FAILED = "The duck's note didn't load, so no duck was spent. Press Ask the duck to try again."

/** The button that opens the round's walkthrough on Beginner. */
export const WALK_ME = 'Walk me through it'

/** The gift note's own name, apart from the lesson note above it and never containing that note's name, so a match on part of a name finds only one. */
export const DUCK_GIFT_LABEL = "Senior dev's note about your rubber duck"

/** What the run row says once a miss has taken the last HP, beside Continue. */
export const LAST_HP_LINE = 'That miss took your last HP, so this run is over.'

/** The heading of a first-day typed room, which says what the player does there. */
export const TYPED_ROOM_HEADING = 'Type some Python'

/** What the full hint's line says where the room pays a no-hints bonus, so a free hint never reads as costing nothing at all. */
export const HINT_BONUS_LINE = `Opening the full hint ends this room's +${BONUS_REWARD} no-hints bonus.`

/** How far down the screen, as a share of its height, a run's results may start and still count as in view; any lower and the page brings them up. */
const RESULTS_IN_VIEW = 0.75

/** The Memory Leak's sketch component. */
type LeakSketchView = ComponentType<{ misses: number }>

/** Where the leak's sketch comes from, loaded only when its fight opens so other typed rooms never download Rough.js; a test may swap load for one that holds or fails. */
export const LEAK_SKETCH_LOADER = {
  // Downloads the sketch's part.
  load: (): Promise<{ LeakSketch: LeakSketchView }> => import('./typed/LeakSketch.tsx'),
}

/** The sketch once it has arrived, so a later room draws it at once with no stand-in. */
let leakArrived: LeakSketchView | undefined

// Gives the leak's sketch for one mount of the screen: the part itself once it has arrived, otherwise a fresh lazy wrapper, so a load that failed in an earlier room is asked for again.
function leakSketchView(): LeakSketchView {
  if (leakArrived) return leakArrived
  return lazy(() =>
    LEAK_SKETCH_LOADER.load().then((m) => {
      leakArrived = m.LeakSketch
      return { default: m.LeakSketch }
    }, loadFailed),
  )
}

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

/** The walkthrough showing: its tier and part, and the press that opened it (null when it opened by itself), which also keys the panel so each press mounts it afresh. */
interface Walk {
  tier: number
  part: number
  press: number | null
}

/** The Duck's note component, whether the part itself or a lazy wrapper over its load. */
type DuckNoteView = ComponentType<ComponentProps<DuckNoteModule['default']>>

// Makes a lazy wrapper over the Duck's note's load, with a failed load marked as one; used only while the part hasn't arrived.
function lazyDuckNote(): DuckNoteView {
  return lazy(() => loadDuckNote().catch(loadFailed))
}

// Says the Duck's note failed to load, with Try again, which takes focus when the note area had it; otherwise the failure is announced.
function DuckLoadFailed({ focus, onRetry }: { focus: boolean; onRetry: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  // Puts focus on Try again, since the stand-in that had it is gone, or announces the failure when nothing there had focus.
  useEffect(() => {
    if (focus) ref.current?.focus()
    else announce(DUCK_FAILED)
  }, [focus])
  return (
    <StickyNote tone="warn">
      {DUCK_FAILED}{' '}
      <Button ref={ref} variant="plain" onClick={onRetry}>
        Try again
      </Button>
    </StickyNote>
  )
}

// Says the Duck's note broke while showing, taking focus when the note area had it, so focus never drops to the page.
function DuckCrashed({ focus }: { focus: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  // Takes focus from the note that broke: when it was just asked for, or when focus was inside the note and dropped to the page as the note went, as on a later redraw; focus anywhere else, such as the editor, stays put.
  useEffect(() => {
    const dropped = document.activeElement === null || document.activeElement === document.body
    if (focus || dropped) ref.current?.focus()
  }, [focus])
  return (
    <div ref={ref} tabIndex={-1} className="duck-crashed">
      <StickyNote tone="warn">{DUCK_CRASHED}</StickyNote>
    </div>
  )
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

// Writes the error's headline: its real name, and its line when Python gave one.
function errorHeadline(error: NonNullable<RoundResult['error']>): string {
  return error.line === null ? error.name : `${error.name} on line ${error.line}`
}

// Sums up a finished round in one sentence for the live region.
function summary(result: RoundResult): string {
  if (result.status === 'passed') return 'Every test passed.'
  if (result.error && result.status !== 'failed') return result.status === 'error' ? `${errorHeadline(result.error)}. ${result.error.plain}` : result.error.plain
  const total = rowCount(result)
  const passed = result.tests.filter((t) => t.passed).length + result.behavior.filter((b) => b.passed).length
  return `${passed} of ${total} tests passed.`
}

// Says what a miss costs, beside Run code: the cost now, with the HP left when one more miss would end the run, and otherwise in a fight whose cost rises, how much each miss adds.
function missWords(typed: TypedFightState): string {
  const rise = missRise(typed)
  if (missCost(typed) >= typed.playerHp) return `A miss costs ${missCost(typed)} HP, and you have ${typed.playerHp} left.`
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

// Shows the round's error, timeout or blocked line, if it has one, in a note of its own look, so it never reads as a tip; the live region has already said it, so the note isn't announced again. A timeout or a blocked import also says it counted as a miss and the HP it took, since the HP number sits far above.
function RoundProblem({ result, cost }: { result: RoundResult; cost: number }) {
  if (!result.error || result.status === 'failed' || result.status === 'passed') return null
  if (result.status === 'error') {
    return (
      <aside className="note note-miss">
        <strong className="error-name">{errorHeadline(result.error)}</strong>
        <span className="error-plain">{result.error.plain}</span>
      </aside>
    )
  }
  return <aside className="note note-miss">{`${result.error.plain} That counts as a miss: ${cost} HP.`}</aside>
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
  const round = draftRound(run.seed, state.roomId, typed.index, challengeId)
  // A round with a result (a reload replays it) starts from the code the player had typed, so the result never sits under an empty editor.
  const [code, setCode] = useState(() => (typed.attempts > 0 ? readDraft(round) : null) ?? starterCode(challenge))
  const [phase, setPhase] = useState<Phase>({ kind: 'editing' })
  const [sent, setSent] = useState<SentRun | null>(null)
  const [duckFocus, setDuckFocus] = useState(false)
  const [asking, setAsking] = useState(false)
  const [askFailed, setAskFailed] = useState(false)
  const [duckTry, setDuckTry] = useState(0)
  const [DuckNoteView, setDuckNoteView] = useState<DuckNoteView>(() => arrivedDuckNote()?.default ?? lazyDuckNote())
  const [LeakSketch] = useState<LeakSketchView>(leakSketchView)
  const busy = useRef(false)
  const runsSent = useRef(0)
  const mounted = useRef(true)
  const sound = useSound()
  const heard = useRef(0)
  const editorRef = useRef<EditorHandle | null>(null)
  const challengeHeading = useRef<HTMLHeadingElement>(null)
  const shownChallenge = useRef(challengeId)
  const tipId = useId()
  const missId = `${tipId}-miss`
  const lastHpId = `${tipId}-last-hp`
  const unsupportedId = `${tipId}-unsupported`
  const duckCountId = `${tipId}-ducks`
  const coarse = useCoarsePointer()
  const keyboardInset = useKeyboardInset(coarse)
  // Walkthroughs are Beginner's, and start after the first day, which has the senior dev's own notes instead.
  const walkthroughsOffered = run.difficulty === 'beginner' && !state.tutorial
  // Gives the walkthrough that opens by itself on a challenge, or null: asked of the save as it stands, so only a tier the save hasn't taught opens.
  const autoWalk = (id: string): Walk | null => {
    const round = PYTHON_CHALLENGES[id]
    const tier = autoOpenTier({ difficulty: run.difficulty, tutorial: state.tutorial, save: state.save, tier: round.tier })
    return tier === null ? null : { tier, part: tier === round.tier ? openingPart(tier, round.behaviorChecks) : 0, press: null }
  }
  const [walk, setWalk] = useState<Walk | null>(() => autoWalk(challengeId))
  const presses = useRef(0)
  const walkButton = useRef<HTMLButtonElement>(null)
  const resultsBox = useRef<HTMLDivElement>(null)
  const runRow = useRef<HTMLDivElement>(null)
  const wasRevealing = useRef(false)
  const waited = useRef(0)
  const speakerName = typed.speaker === 'seniorDev' ? TYPED_ROOM_HEADING : TYPED_BUGS[typed.speaker as keyof typeof TYPED_BUGS].name
  const intro = typed.speaker === 'seniorDev' ? null : TYPED_BUGS[typed.speaker as keyof typeof TYPED_BUGS].intro

  // Starts the speed clock when the room opens.
  useEffect(() => {
    dispatch({ type: 'typedStart', nowMs: Date.now() })
  }, [dispatch])

  // Notes when the screen leaves, so a note part that arrives afterwards spends nothing.
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // On a new challenge: fresh starter code, focus on its heading, and its walkthrough if its tier hasn't been taught (a taught tier leaves the panel as it was).
  useEffect(() => {
    if (shownChallenge.current === challengeId) return
    shownChallenge.current = challengeId
    setCode(starterCode(PYTHON_CHALLENGES[challengeId]))
    challengeHeading.current?.focus()
    const opens = autoWalk(challengeId)
    if (opens !== null) setWalk(opens)
    // Only a new challenge asks the rule again; the save it reads changes as soon as a walkthrough shows.
  }, [challengeId])

  // Keeps the code as the round's draft, so a reload brings it back.
  useEffect(() => writeDraft(round, code), [round, code])

  const walkTier = walk?.tier
  // Remembers in the save each tier the panel shows, so it never opens by itself again; tier 7 counts once whatever part shows.
  useEffect(() => {
    if (walkTier !== undefined) dispatch({ type: 'walkthroughSeen', tier: walkTier })
  }, [walkTier, dispatch])

  // Opens the round's walkthrough at the part its rule checks, mounted afresh so focus goes to its heading, even when it already shows.
  const walkMeThrough = useCallback(() => {
    presses.current += 1
    setWalk({ tier: challenge.tier, part: openingPart(challenge.tier, challenge.behaviorChecks), press: presses.current })
  }, [challenge])

  // Shows another tier picked in the panel (or Basics leading on to the round's tier) in the same panel.
  const walkToTier = useCallback(
    (tier: number) => setWalk((at) => (at === null ? null : { ...at, tier, part: tier === challenge.tier ? openingPart(tier, challenge.behaviorChecks) : 0 })),
    [challenge],
  )

  // Puts the walkthrough away and hands focus to Walk me through it, so it never drops to the page.
  const walkDone = useCallback(() => {
    walkButton.current?.focus()
    setWalk(null)
  }, [])

  // Moves focus to the challenge from a walkthrough that opened by itself, which brings the challenge into view and leaves the panel open above it.
  const skipToChallenge = useCallback(() => {
    challengeHeading.current?.focus()
  }, [])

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
      const lostNow = after.status === 'lost'
      const rises = phase.result.status !== 'passed' && missRise(typed) > 0 && !lostNow
      const said = rises ? `${summary(phase.result)} The leak rises: the next miss costs ${missCost(after)}.` : summary(phase.result)
      announce(lostNow ? `${said} ${LAST_HP_LINE}` : said)
      if (phase.result.status === 'passed') setPhase({ kind: 'passed', result: phase.result, at: phase.at })
      else settle(phase.result, phase.at)
      return
    }
    const step = reducedMotion() ? rows : phase.shown + 1
    const timer = window.setTimeout(() => setPhase({ ...phase, shown: step }), reducedMotion() ? 0 : TICK_MS)
    return () => window.clearTimeout(timer)
  }, [phase, settle, sound, typed])

  const revealStarts = phase.kind === 'revealing' && phase.shown === 0
  // Brings a run's results into view as they start to tick in, when they would land in the lower part of the screen or under it, so a press of Run code always shows an answer; focus stays on Run code.
  useEffect(() => {
    const box = resultsBox.current
    if (!revealStarts || box === null) return
    const top = box.getBoundingClientRect().top
    if (top >= 0 && top <= window.innerHeight * RESULTS_IN_VIEW) return
    bringIntoView(box, 'start')
  }, [revealStarts])

  const revealing = phase.kind === 'revealing'
  const continueShown = phase.kind === 'passed' || typed.status === 'lost'
  // Once a run's results have all ticked in, brings them into view when they end under the screen, moving no further than that takes. When Continue is waiting in the run row and can't show together with them, the page stays put, so Continue is never pushed off the top.
  useEffect(() => {
    const ended = wasRevealing.current && !revealing
    wasRevealing.current = revealing
    const box = resultsBox.current?.getBoundingClientRect()
    const row = runRow.current?.getBoundingClientRect()
    if (!ended || !box || !row) return
    const bottom = visibleBottom()
    if (box.bottom <= bottom || (continueShown && box.bottom - row.top > bottom)) return
    bringIntoView(resultsBox.current!, 'nearest')
  }, [revealing, continueShown])

  const waitingForPython = phase.kind === 'running' && (runner.status === 'loading' || runner.status === 'waiting')
  // Adds up how long this room's runs have waited for a Python to be ready, so the speed clock can leave that time out.
  useEffect(() => {
    if (!waitingForPython) return
    const from = Date.now()
    return () => {
      waited.current += Date.now() - from
    }
  }, [waitingForPython])

  // Sends the code to the runner; a second press while it runs does nothing.
  const runCode = useCallback(() => {
    if (runner.status === 'unsupported') return announce(UNSUPPORTED_NOTE)
    if (busy.current) return
    busy.current = true
    runsSent.current += 1
    setPhase({ kind: 'running' })
    setDuckFocus(false)
    setAskFailed(false)
    announce('Running your code.')
    const sentCode = code
    runner.run(challengeId, sentCode).then(
      (result) => {
        setSent({ result, code: sentCode })
        setPhase({ kind: 'revealing', result, at: Date.now() - waited.current, shown: 0 })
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
    if (run.bounty < run.fullHintCost) return announce(`Needs ${run.fullHintCost} Bug Bounty.`)
    dispatch({ type: 'useHint', kind: 'full' })
  }, [run.bounty, run.fullHintCost, dispatch])

  const last = typed.last
  const lastFailed = last !== null && typed.status === 'playing' && (last.status === 'failed' || last.status === 'error')
  const duckRun = sent !== null && lastFailed && sent.result === last ? sent : null
  const askShown = duckRun !== null && !typed.duckAsked && (phase.kind === 'editing' || phase.kind === 'running')
  const duckCode = typed.duckAsked && lastFailed ? typed.duckCode : undefined
  const noteShown = duckCode !== undefined && phase.kind === 'editing'
  const giftShown = askShown && state.tutorial && run.ducks === TUTORIAL_DUCKS

  const noDucks = state.tutorial ? NO_DUCKS_TODAY : NO_DUCKS

  // Loads the Duck's note first and only then spends a duck on the failed run, so a failed download costs nothing; or says why it can't be asked.
  const askDuck = useCallback(() => {
    if (duckRun === null || asking) return
    if (run.ducks <= 0) return announce(noDucks)
    if (phase.kind === 'running') return announce(DUCK_RUN_WAIT)
    if (phase.kind !== 'editing') return
    const runAtPress = runsSent.current
    const code = duckRun.code
    setAsking(true)
    setAskFailed(false)
    loadDuckNote().then(
      (part) => {
        setAsking(false)
        if (!mounted.current || runsSent.current !== runAtPress) return
        setDuckNoteView(() => part.default)
        setDuckFocus(true)
        dispatch({ type: 'askDuck', code })
      },
      () => {
        setAsking(false)
        if (!mounted.current || runsSent.current !== runAtPress) return
        setAskFailed(true)
        announce(DUCK_ASK_FAILED)
        update.check()
      },
    )
  }, [phase.kind, duckRun, asking, run.ducks, noDucks, dispatch, update])

  // Loads the Duck's note again after a failed load, with focus on its stand-in, since the Try again that had it is gone.
  const retryDuck = useCallback(() => {
    setDuckNoteView(() => arrivedDuckNote()?.default ?? lazyDuckNote())
    setDuckTry((n) => n + 1)
    setDuckFocus(true)
  }, [])

  // Stops asking the note to take focus once its heading has it, so focus moves once per open.
  const duckFocused = useCallback(() => setDuckFocus(false), [])

  // Starts fetching the Duck's note as soon as its button shows with a duck to spend, so a press usually opens it at once.
  useEffect(() => {
    if (askShown && run.ducks > 0) loadDuckNote().catch(() => undefined)
  }, [askShown, run.ducks])

  const unsupported = runner.status === 'unsupported'
  const lost = typed.status === 'lost'
  const locked = phase.kind === 'running' || phase.kind === 'revealing' || phase.kind === 'passed' || lost
  const showing =
    phase.kind === 'revealing' || phase.kind === 'passed'
      ? { result: phase.result, shown: phase.kind === 'passed' ? rowCount(phase.result) : phase.shown, final: phase.kind === 'passed' }
      : typed.attempts > 0 && typed.last !== null
        ? { result: typed.last, shown: rowCount(typed.last), final: true }
        : null
  const failedToLoad = phase.kind === 'failedToLoad' || runner.status === 'failed'
  const syntaxOpen = run.difficulty === 'beginner' || typed.hints.syntax
  const short = run.bounty < run.fullHintCost
  const fullHintName = run.fullHintCost === 0 ? 'Full hint (free on Beginner)' : `Full hint (${run.fullHintCost} Bug Bounty)`
  const roomKind = state.floor?.rooms.find((r) => r.id === state.roomId)?.kind
  const bonusShown = !typed.hints.full && !lost && typed.cleanSoFar.noHints && (roomKind === 'elite' || roomKind === 'boss')
  const hintBonusId = `${tipId}-hint-bonus`
  const left = checksLeft(phase.kind === 'passed' ? applyRound(typed, phase.result, phase.at).state : typed)
  const leakBox = <span className="leak-sketch-wait" aria-hidden="true" />

  return (
    <div className={coarse ? 'typed has-keys' : 'typed'} style={coarse ? ({ '--keyboard-inset': `${keyboardInset}px` } as CSSProperties) : undefined}>
      <header className="typed-header">
        <h1 tabIndex={-1}>{speakerName}</h1>
        {intro && <p className="lede">{intro}</p>}
        <div className="typed-numbers">
          <p className="hp-line">
            HP {run.hp} of {run.maxHp}
          </p>
          <p>Bug Bounty {run.bounty}</p>
          <p className="checks-left">
            Tests to pass: {left}
            <span className="check-marks" aria-hidden="true">
              {Array.from({ length: left }, (_, i) => (
                <span key={i} className="check-mark" />
              ))}
            </span>
          </p>
        </div>
      </header>

      {state.tutorial && state.roomId !== null && <DevNote key={state.roomId} roomId={state.roomId} />}
      {walkthroughsOffered && walk !== null && (
        <WalkthroughNote
          key={walk.press ?? 'by-itself'}
          tier={walk.tier}
          part={walk.part}
          maxTier={challenge.tier}
          then={challenge.tier}
          focusOnOpen={walk.press !== null}
          stuckRow={runRow}
          onSkip={walk.press === null ? skipToChallenge : undefined}
          onTier={walkToTier}
          onDone={walkDone}
        />
      )}

      <section className="challenge" aria-labelledby={`${tipId}-challenge`}>
        <h2 id={`${tipId}-challenge`} ref={challengeHeading} tabIndex={-1}>
          Challenge {typed.index + 1} of {total}
        </h2>
        <p className="prompt">{challenge.prompt}</p>

        <div className="hints">
          {syntaxOpen ? (
            <section className="hint" aria-label="Syntax hint">
              <p>
                <strong>Syntax hint:</strong> <CodeText text={challenge.hints.syntax} />
              </p>
            </section>
          ) : (
            !lost && (
              <Button variant="plain" onClick={() => dispatch({ type: 'useHint', kind: 'syntax' })}>
                Syntax hint
              </Button>
            )
          )}
          {typed.hints.full ? (
            <section className="hint" aria-label="Full hint">
              <p>
                <strong>Full hint:</strong> <CodeText text={challenge.hints.full} />
              </p>
            </section>
          ) : (
            !lost && (
              <Button variant="plain" aria-disabled={short || undefined} aria-describedby={bonusShown ? hintBonusId : undefined} onClick={fullHint}>
                {fullHintName}
                {short && (
                  <>
                    {' '}
                    <span className="hint-needs">Needs {run.fullHintCost} Bug Bounty</span>
                  </>
                )}
              </Button>
            )
          )}
          {walkthroughsOffered && (
            <Button ref={walkButton} variant="plain" onClick={walkMeThrough}>
              {WALK_ME}
            </Button>
          )}
          {bonusShown && (
            <p id={hintBonusId} className="meta hint-bonus">
              {HINT_BONUS_LINE}
            </p>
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
        <p id={tipId} className="meta editor-tip" style={phase.kind === 'passed' || lost ? { visibility: 'hidden' } : undefined}>
          {EDITOR_TIP}
        </p>
      </div>

      <div className="run-row" ref={runRow}>
        {unsupported && (
          <Button variant="accent" aria-describedby={missId} onClick={() => dispatch({ type: 'passRoom' })}>
            {PASS_BUTTON}
          </Button>
        )}
        {phase.kind === 'passed' || lost ? (
          <Button
            variant="accent"
            aria-describedby={lost ? lastHpId : undefined}
            onClick={phase.kind === 'passed' ? () => settle(phase.result, phase.at) : () => dispatch({ type: 'continue' })}
          >
            {phase.kind === 'passed' && typed.index + 1 < total ? 'Next challenge' : 'Continue'}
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
        {lost && (
          <span id={lastHpId} className="meta">
            {LAST_HP_LINE}
          </span>
        )}
        {phase.kind !== 'running' && phase.kind !== 'passed' && !lost && (
          <span id={missId} className="meta">
            {unsupported ? PASS_TIP : missWords(typed)}
          </span>
        )}
      </div>

      {missRise(typed) > 0 && (
        <div className="leak">
          <LoadBoundary fallback={leakBox} crashed={leakBox} onError={() => undefined}>
            <Suspense fallback={leakBox}>
              <LeakSketch misses={typed.misses} />
            </Suspense>
          </LoadBoundary>
          {typed.misses > 0 && !lost && <p className="leak-words">The leak rises: the next miss costs {missCost(typed)}</p>}
        </div>
      )}

      {showing && (
        <div className="results" ref={resultsBox}>
          {showing.final && <RoundProblem result={showing.result} cost={typed.hpLost ?? missCost(typed) - missRise(typed)} />}
          {giftShown && state.roomId !== null && <DevNote key={`${state.roomId}-duck`} roomId="tut-duck" label={DUCK_GIFT_LABEL} />}
          {askShown && (
            <div className="duck-ask">
              <Button
                variant="plain"
                className={run.ducks <= 0 ? 'duck-out' : undefined}
                aria-disabled={phase.kind === 'running' || run.ducks <= 0 || asking || undefined}
                aria-describedby={duckCountId}
                onClick={askDuck}
              >
                {ASK_DUCK}
              </Button>
              <span id={duckCountId} className="meta">
                {run.ducks <= 0 ? noDucks : phase.kind === 'running' ? DUCK_RUN_WAIT : `${run.ducks} ${run.ducks === 1 ? 'duck' : 'ducks'} left`}
              </span>
              {askFailed && <p className="meta duck-ask-failed">{DUCK_ASK_FAILED}</p>}
            </div>
          )}
          {noteShown && last !== null && (
            <LoadBoundary
              key={duckTry}
              onError={update.check}
              fallback={<DuckLoadFailed focus={duckFocus} onRetry={retryDuck} />}
              crashed={<DuckCrashed focus={duckFocus} />}
            >
              <Suspense fallback={<DuckWait focus={duckFocus} />}>
                <DuckNoteView result={last} code={duckCode} challenge={challenge} focusOnOpen={duckFocus} onFocused={duckFocused} />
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
