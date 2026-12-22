/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.5
 * Intent: The senior dev's walkthrough on a typed round: a sticky note that steps through one tier's worked example, showing the code so far with the step's new lines marked, why they are there, and on the last step what the code prints, with tabs for tier 7's three parts and a quiet row to open any earlier tier's walkthrough.
 * Decision: A sibling of the first day's note, not a change to it: the same sticky note look, the same "Senior dev" signature and the same place in the page's flow, but with steps, which the first day's notes don't need. It only reads the walkthrough words and calls back, so the typed screen owns when it opens, which tier it shows and what Got it records; nothing here touches the game's state. It loads with the typed screen's walkthrough part, never with the first screen. The code is shown as it would be typed, a line to a row that never wraps (walkthrough lines are at most 24 characters), and each new line carries a pencil bar and the word "new", so the mark never rests on color alone; the word is left out of a copy. When the code is wider than the note, as at text size 1.5 on a phone, the block scrolls sideways as a last resort, and only then becomes a labelled tab stop so a keyboard can scroll it. Steps live in the panel's own state and start over when the tier or part it is given changes. Focus follows the player: a panel opened from a press takes focus on its heading, one that opened by itself leaves focus alone, a tier picked inside the panel moves focus to the new heading because the pressed button goes, Back to the first step moves focus to Next because Back goes, and Next keeps focus as it turns into Got it on the last step, since it is the same button. Each step change is read out through the app's live region. Tier 7's parts are real tabs: arrow keys, Home and End move between them and only the picked one is in the tab order. A step fades in briefly with full motion, and with reduced motion the class that fades it is left off, so nothing changes but the words. Version 1.1 (stage 6, Task 5): putting it away takes one press from any step, so a quiet Got it sits beside Back and Next on every step; on the last step Got it is the step's own button and the quiet one goes, so there is never a second Got it, while Basics leading on to a tier keeps On to that tier as its button with the quiet Got it beside it. Basics is named by the rule's own BASICS. Version 1.2 (stage 6, Task 11): a panel that opened by itself gets a quiet Skip to the challenge beside its heading, its first stop, since it stands above the challenge a player has not asked it to cover; the screen moves focus to the challenge and the panel stays open to come back to. A panel the player opened has no Skip. Version 1.3 (stage 6, Task 11): the screen audit found the quiet Got it first in the moves, where Back is expected, and Next able to land alone on a second line. The moves now run Back, Next (or the last step's own button), then the quiet Got it, so the panel's main move comes first in both reading and Tab order. Version 1.4 (stage 6, laptop check): each step is taller than the one before, and the last adds what the code prints, so on a laptop Got it ended up under the screen. After Next or Back the page now moves just enough to show the moves again, unless the step is too tall to show whole, when it stays put so the step's first lines are never pushed off the top. Opening the panel moves nothing, since the player didn't ask for it. On a touch screen the run row sticks over the foot of the page, so the moves are brought clear of it too; its height changes with the text size, so it is measured each time. Version 1.5 (stage 7): a step's words set their code as code, as hints do, and are read aloud without the marks.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, RefObject } from 'react'
import { WALKTHROUGHS } from '../../content/walkthroughs.ts'
import { BASICS } from '../../core/walkthroughRule.ts'
import type { WalkthroughPart } from '../../content/walkthroughs.ts'
import type { Tier } from '../../content/reference.ts'
import { Button } from '../../ui/Button.tsx'
import { CodeText, plainWords } from '../../ui/CodeText.tsx'
import { announce } from '../../ui/LiveRegion.tsx'
import { bringIntoView, reducedMotion, visibleBottom } from '../../ui/motion.ts'
import { TIER_NAMES } from '../between/words.ts'
import './walkthrough.css'

/** The region's accessible name. */
export const WALKTHROUGH_LABEL = 'Walkthrough'

/** The quiet button at the top of a panel that opened by itself. */
export const SKIP_TO_CHALLENGE = 'Skip to the challenge'

/** The gap in pixels left under the moves when the page brings them back into view, so a button never looks cut off by the edge. */
const MOVES_GAP = 12

/** What the panel is given: the tier and part to show, the row that can stick over its foot, the highest tier the Other walkthroughs row offers, the tier Basics' last step leads on to, whether it opened from a press, and who to tell when the player picks another tier or puts it away. */
export interface WalkthroughNoteProps {
  tier: number
  part: number
  maxTier: number
  then?: number
  focusOnOpen: boolean
  /** The run row, which sticks to the foot of a touch screen and can cover the panel's moves. */
  stuckRow?: RefObject<HTMLElement | null>
  /** Given only to a panel that opened by itself: moves the player on to the challenge, leaving the panel open. */
  onSkip?: () => void
  onTier(tier: number): void
  onDone(): void
}

/** Where the panel is: the tier and part it was given, the part showing (tier 7's tabs can change it) and the step showing. */
interface Place {
  tier: number
  part: number
  showing: number
  step: number
}

/** Where focus goes once the next step or tier has drawn, because the control that had it is gone: the heading once the given tier shows, or Next. */
type FocusAfter = { to: 'heading'; tier: number } | { to: 'forward' } | null

// Gives a tier's name as the game says it.
function tierName(tier: number): string {
  return TIER_NAMES[tier] ?? `Tier ${tier}`
}

// Gives the place a tier and part start at: step 1 of that part, or of the first part when the tier has no such part.
function startAt(tier: number, part: number, parts: readonly WalkthroughPart[]): Place {
  return { tier, part, showing: part >= 0 && part < parts.length ? part : 0, step: 0 }
}

// Shows one step's code a line to a row, marking the step's new lines with a bar and the word new, and becomes a labelled tab stop only while it is wider than the note.
function StepCode({ code, newLines }: { code: string; newLines: readonly number[] }) {
  const block = useRef<HTMLPreElement>(null)
  const [scrolls, setScrolls] = useState(false)

  // Checks whether the code is wider than the note now and whenever the note changes size.
  useLayoutEffect(() => {
    const element = block.current
    if (!element) return
    const check = () => setScrolls(element.scrollWidth > element.clientWidth)
    check()
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(check)
    observer.observe(element)
    return () => observer.disconnect()
  }, [code])

  return (
    <pre ref={block} className="walkthrough-block" {...(scrolls ? { tabIndex: 0, role: 'region', 'aria-label': 'Code' } : {})}>
      {code.split('\n').map((line, i) => {
        const fresh = newLines.includes(i + 1)
        return (
          <span key={i} className="walkthrough-line" data-new={fresh || undefined}>
            {fresh && <span className="walkthrough-new">new</span>}
            <code className="walkthrough-code">{line}</code>
          </span>
        )
      })}
    </pre>
  )
}

// Renders the walkthrough panel for a tier, or nothing for a tier with no walkthrough.
export function WalkthroughNote({ tier, part, maxTier, then, focusOnOpen, stuckRow, onSkip, onTier, onDone }: WalkthroughNoteProps) {
  const parts = WALKTHROUGHS[tier as Tier]?.parts ?? []
  const [place, setPlace] = useState<Place>(() => startAt(tier, part, parts))
  const heading = useRef<HTMLHeadingElement>(null)
  const forward = useRef<HTMLButtonElement>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const focusAfter = useRef<FocusAfter>(null)
  const stepBox = useRef<HTMLDivElement>(null)
  const moves = useRef<HTMLDivElement>(null)
  const stepped = useRef(false)
  const id = useId()

  // A new tier or part from the screen starts over at its first step.
  let at = place
  if (place.tier !== tier || place.part !== part) {
    at = startAt(tier, part, parts)
    setPlace(at)
  }

  // Takes focus on the heading when the panel opens from a press, or is pressed open again while showing.
  useEffect(() => {
    if (focusOnOpen) heading.current?.focus()
  }, [focusOnOpen])

  // Moves focus once a step or tier has drawn, when the control that had it went; a tier the screen never switched to moves nothing.
  useEffect(() => {
    const target = focusAfter.current
    focusAfter.current = null
    if (target?.to === 'heading' && target.tier === at.tier) heading.current?.focus()
    if (target?.to === 'forward') forward.current?.focus()
  }, [at.tier, at.showing, at.step])

  // Once a step picked with Next or Back has drawn, brings the moves back into view if it pushed them off the screen and the step still fits above them.
  useEffect(() => {
    const pressed = stepped.current
    stepped.current = false
    const top = stepBox.current?.getBoundingClientRect().top
    const row = moves.current?.getBoundingClientRect()
    if (!pressed || top === undefined || !row) return
    const over = stuckRow?.current
    const covered = over && getComputedStyle(over).position === 'sticky' ? over.getBoundingClientRect().height : 0
    const clear = covered + MOVES_GAP
    const bottom = visibleBottom() - clear
    if (row.bottom <= bottom || row.bottom - top > bottom) return
    moves.current!.style.scrollMarginBottom = `${clear}px`
    bringIntoView(moves.current!, 'nearest')
  }, [at.showing, at.step, stuckRow])

  const shown = parts[at.showing]
  if (shown === undefined) return null
  const step = shown.steps[at.step]
  const last = at.step === shown.steps.length - 1
  const leadTo = last && tier === BASICS && then !== undefined && then !== BASICS ? then : null
  const others = Array.from({ length: Math.max(0, maxTier) }, (_, i) => i + 1).filter((t) => t !== tier && WALKTHROUGHS[t as Tier] !== undefined)
  const tabbed = parts.length > 1

  // Shows another step of the part showing and reads it out.
  function goTo(next: number, inPart = at.showing) {
    const steps = parts[inPart].steps
    setPlace({ ...at, showing: inPart, step: next })
    announce(`Step ${next + 1} of ${steps.length}. ${plainWords(steps[next].say)}`)
  }

  // Goes back a step; Back leaves on the first step, so focus goes to Next.
  function back() {
    if (at.step === 1) focusAfter.current = { to: 'forward' }
    stepped.current = true
    goTo(at.step - 1)
  }

  // Goes on a step, or on the last step leads on to the next tier or puts the panel away.
  function next() {
    if (!last) {
      stepped.current = true
      return goTo(at.step + 1)
    }
    if (leadTo !== null) {
      focusAfter.current = { to: 'heading', tier: leadTo }
      return onTier(leadTo)
    }
    onDone()
  }

  // Opens another tier picked from the row; the pressed button leaves the row, so focus goes to the new heading.
  function pickTier(other: number) {
    focusAfter.current = { to: 'heading', tier: other }
    onTier(other)
  }

  // Moves between tier 7's part tabs with the arrow keys, Home and End, picking the tab it lands on.
  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const moves: Record<string, number> = { ArrowRight: at.showing + 1, ArrowLeft: at.showing - 1, Home: 0, End: parts.length - 1 }
    const to = moves[event.key]
    if (to === undefined) return
    event.preventDefault()
    const landed = (to + parts.length) % parts.length
    goTo(0, landed)
    tabs.current[landed]?.focus()
  }

  const stepBody = (
    <div ref={stepBox} key={`${tier}-${at.showing}-${at.step}`} className={reducedMotion() ? 'walkthrough-step' : 'walkthrough-step walkthrough-step-in'}>
      <p className="walkthrough-count">
        Step {at.step + 1} of {shown.steps.length}
      </p>
      <StepCode code={step.code} newLines={step.newLines} />
      <p className="walkthrough-say">
        <CodeText text={step.say} />
      </p>
      {last && (
        <figure className="walkthrough-output" aria-labelledby={`${id}-prints`}>
          <figcaption id={`${id}-prints`}>What it prints</figcaption>
          <pre>{shown.output}</pre>
        </figure>
      )}
    </div>
  )

  return (
    <aside className="note note-info walkthrough" aria-label={WALKTHROUGH_LABEL}>
      <div className="walkthrough-top">
        <h2 ref={heading} tabIndex={-1} className="walkthrough-heading">
          Walkthrough: {tierName(tier)}
        </h2>
        {onSkip !== undefined && (
          <Button variant="quiet" onClick={onSkip}>
            {SKIP_TO_CHALLENGE}
          </Button>
        )}
      </div>
      {tabbed && (
        <div role="tablist" aria-label="Parts" className="walkthrough-tabs">
          {parts.map((p, i) => (
            <button
              key={p.idea}
              ref={(el) => {
                tabs.current[i] = el
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${i}`}
              aria-selected={i === at.showing}
              aria-controls={`${id}-part`}
              tabIndex={i === at.showing ? 0 : -1}
              className="walkthrough-tab"
              onClick={() => goTo(0, i)}
              onKeyDown={onTabKey}
            >
              {p.idea}
            </button>
          ))}
        </div>
      )}
      {tabbed ? (
        <div role="tabpanel" id={`${id}-part`} aria-labelledby={`${id}-tab-${at.showing}`}>
          {stepBody}
        </div>
      ) : (
        stepBody
      )}
      <div className="dev-note-foot">
        <p className="dev-note-sign">Senior dev</p>
        <div ref={moves} className="walkthrough-moves">
          {at.step > 0 && (
            <Button variant="plain" onClick={back}>
              Back
            </Button>
          )}
          <Button ref={forward} variant="plain" onClick={next}>
            {!last ? 'Next' : leadTo !== null ? `On to ${tierName(leadTo)}` : 'Got it'}
          </Button>
          {(!last || leadTo !== null) && (
            <Button variant="quiet" onClick={onDone}>
              Got it
            </Button>
          )}
        </div>
      </div>
      {others.length > 0 && (
        <div role="group" aria-labelledby={`${id}-others`} className="walkthrough-others">
          <p id={`${id}-others`}>Other walkthroughs</p>
          {others.map((other) => (
            <Button key={other} variant="quiet" onClick={() => pickTier(other)}>
              {tierName(other)}
            </Button>
          ))}
        </div>
      )}
    </aside>
  )
}
