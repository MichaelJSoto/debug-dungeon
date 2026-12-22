/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.4
 * Intent: Checks the walkthrough panel on its own: its heading and step count, the code with the step's new lines marked in words, stepping with Back and Next, the last step's output and Got it, tier 7's part tabs, the Other walkthroughs row, Basics leading on to the round's tier, where focus goes, its region name and reduced motion.
 * Decision: The panel only reads the walkthrough words and calls back, so it is rendered alone with spies for its callbacks, and every expected word comes from WALKTHROUGHS itself, so a later edit to a walkthrough's words needs no change here. The typed screen's own tests check that it opens and puts away in a real round. Version 1.1 (stage 6, Task 5): putting the panel away takes one press from any step, so a quiet Got it shows on every step but the last, where Got it is the step's own button; Basics' last step keeps On to its tier with the quiet Got it beside it. The stylesheet is read as text to check that a new line's wash runs the width of the widest line when the code scrolls sideways. Version 1.2 (stage 6, Task 11): the moves run Back, Next, then the quiet Got it, and the stylesheet gives the moves a full line of their own on a phone. Version 1.3 (stage 6, laptop check): a step that pushes the moves under the screen brings them back into view, a step too tall to show whole leaves the page alone, and opening never moves the page. jsdom lays nothing out, so the step and the moves are given places by hand; the browser specs check the real ones. Version 1.4 (stage 7): a step's words are compared as they read, and their code, their spoken form and the size of the word new are checked.
 */
import { readFileSync } from 'node:fs'
import { render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { WALKTHROUGHS } from '../../src/content/walkthroughs.ts'
import { WalkthroughNote } from '../../src/screens/typed/WalkthroughNote.tsx'
import { plainWords } from '../../src/ui/CodeText.tsx'
import { LiveRegion } from '../../src/ui/LiveRegion.tsx'

/** The class the panel puts on a step's body to fade it in, left off under reduced motion. */
const FADE = 'walkthrough-step-in'

/** Tier 3's one part, four steps long. */
const LOOPS = WALKTHROUGHS[3].parts[0]

// Puts the root's motion setting back after a test that turns it down.
afterEach(() => {
  delete document.documentElement.dataset.motion
})

// Renders the panel on the given tier and part, returning its callbacks.
function show(props: Partial<{ tier: number; part: number; maxTier: number; then: number; focusOnOpen: boolean; stuckRow: { current: HTMLElement | null } }> = {}) {
  const onTier = vi.fn()
  const onDone = vi.fn()
  const view = render(<WalkthroughNote tier={3} part={0} maxTier={3} focusOnOpen={false} onTier={onTier} onDone={onDone} {...props} />)
  return { onTier, onDone, view }
}

// Returns the panel's region.
function panel(): HTMLElement {
  return screen.getByRole('complementary', { name: 'Walkthrough' })
}

// Returns the words under the step's code as they read, without the marks around their code.
function said(): string {
  return panel().querySelector('.walkthrough-say')!.textContent!
}

// Checks the code named in a step's words is set as code, and that the step is read aloud without the marks around it.
test("a step's words set their code as code and read it aloud plainly", async () => {
  render(<LiveRegion />)
  show()
  const codes = Array.from(panel().querySelectorAll('.walkthrough-say code.inline-code'), (code) => code.textContent)
  expect(codes).toEqual(['range(2, 9)'])
  expect(said()).not.toContain('`')
  await userEvent.setup().click(within(panel()).getByRole('button', { name: 'Next' }))
  const words = `Step 2 of 4. ${plainWords(LOOPS.steps[1].say)}`
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent(words))
})

// Returns the panel's code lines, in order, as the elements that hold them.
function codeLines(): HTMLElement[] {
  return Array.from(panel().querySelectorAll<HTMLElement>('.walkthrough-line'))
}

// Checks the first step shows the heading, the count, the step's code with its new lines marked by the word new, its words and the signature.
test('the first step shows the heading, the count, the marked code, its words and the signature', () => {
  show()
  const step = LOOPS.steps[0]
  expect(within(panel()).getByRole('heading', { name: 'Walkthrough: Loops' })).toBeInTheDocument()
  expect(within(panel()).getByText('Step 1 of 4')).toBeInTheDocument()
  expect(said()).toBe(plainWords(step.say))
  expect(within(panel()).getByText('Senior dev')).toBeInTheDocument()
  const lines = codeLines()
  const code = step.code.split('\n')
  expect(lines).toHaveLength(code.length)
  lines.forEach((line, i) => {
    expect(line.querySelector('.walkthrough-code')?.textContent).toBe(code[i])
    const marked = step.newLines.includes(i + 1)
    expect(line.querySelector('.walkthrough-new')?.textContent ?? null).toBe(marked ? 'new' : null)
  })
})

// Checks a later step marks only that step's new lines, so an old line loses its marker.
test('a later step marks only its own new lines', async () => {
  show()
  await userEvent.setup().click(within(panel()).getByRole('button', { name: 'Next' }))
  const step = LOOPS.steps[1]
  const marked = codeLines().flatMap((line, i) => (line.querySelector('.walkthrough-new') ? [i + 1] : []))
  expect(marked).toEqual(step.newLines)
})

// Checks Back is absent on the first step, and Next and Back move one step each way.
test('Next and Back move between steps and Back is absent on the first', async () => {
  show()
  const user = userEvent.setup()
  expect(within(panel()).queryByRole('button', { name: 'Back' })).toBeNull()
  await user.click(within(panel()).getByRole('button', { name: 'Next' }))
  expect(within(panel()).getByText('Step 2 of 4')).toBeInTheDocument()
  expect(said()).toBe(plainWords(LOOPS.steps[1].say))
  await user.click(within(panel()).getByRole('button', { name: 'Back' }))
  expect(within(panel()).getByText('Step 1 of 4')).toBeInTheDocument()
  expect(within(panel()).queryByRole('button', { name: 'Back' })).toBeNull()
})

// Checks going back to the first step moves focus to Next, since Back, which had it, goes.
test('going back to the first step keeps focus in the panel on Next', async () => {
  show()
  const user = userEvent.setup()
  await user.click(within(panel()).getByRole('button', { name: 'Next' }))
  await user.click(within(panel()).getByRole('button', { name: 'Back' }))
  expect(within(panel()).getByRole('button', { name: 'Next' })).toHaveFocus()
})

// Checks the last step shows the output and Got it in Next's place, keeping focus on it, and Got it calls onDone.
test('the last step shows the output and Got it, which calls onDone', async () => {
  const { onDone } = show()
  const user = userEvent.setup()
  for (let i = 0; i < 3; i++) await user.click(within(panel()).getByRole('button', { name: 'Next' }))
  expect(within(panel()).getByText('Step 4 of 4')).toBeInTheDocument()
  expect(within(panel()).queryByRole('button', { name: 'Next' })).toBeNull()
  const gotIt = within(panel()).getByRole('button', { name: 'Got it' })
  expect(gotIt).toHaveFocus()
  const output = within(panel()).getByRole('figure', { name: 'What it prints' })
  expect(output.querySelector('pre')?.textContent).toBe(LOOPS.output)
  expect(onDone).not.toHaveBeenCalled()
  await user.click(gotIt)
  expect(onDone).toHaveBeenCalledOnce()
})

// Checks the output shows only on the last step.
test('the output shows only on the last step', () => {
  show()
  expect(within(panel()).queryByRole('figure', { name: 'What it prints' })).toBeNull()
})

// Checks tier 7 shows its three parts as tabs named by their ideas, opens at the given part, and a tab starts its part from step 1.
test('tier 7 shows three part tabs and opens at the given part', async () => {
  show({ tier: 7, part: 2, maxTier: 7 })
  const parts = WALKTHROUGHS[7].parts
  const tabs = within(panel()).getAllByRole('tab')
  expect(tabs.map((t) => t.textContent)).toEqual(parts.map((p) => p.idea))
  expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
  expect(within(panel()).getByRole('tabpanel')).toHaveAccessibleName(parts[2].idea)
  expect(within(panel()).getByText(`Step 1 of ${parts[2].steps.length}`)).toBeInTheDocument()
  expect(said()).toBe(plainWords(parts[2].steps[0].say))
  const user = userEvent.setup()
  await user.click(within(panel()).getByRole('button', { name: 'Next' }))
  await user.click(tabs[0])
  expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
  expect(within(panel()).getByText(`Step 1 of ${parts[0].steps.length}`)).toBeInTheDocument()
  expect(said()).toBe(plainWords(parts[0].steps[0].say))
})

// Checks the part tabs move with the arrow keys, Home and End, as tabs do, with only the picked tab in the tab order.
test('tier 7 part tabs move with the arrow keys', async () => {
  show({ tier: 7, part: 0, maxTier: 7 })
  const user = userEvent.setup()
  const tabs = within(panel()).getAllByRole('tab')
  expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1])
  tabs[0].focus()
  await user.keyboard('{ArrowRight}')
  expect(tabs[1]).toHaveFocus()
  expect(tabs[1]).toHaveAttribute('aria-selected', 'true')
  await user.keyboard('{End}')
  expect(tabs[2]).toHaveFocus()
  await user.keyboard('{ArrowRight}')
  expect(tabs[0]).toHaveFocus()
  await user.keyboard('{ArrowLeft}')
  expect(tabs[2]).toHaveFocus()
  await user.keyboard('{Home}')
  expect(tabs[0]).toHaveFocus()
})

// Checks a tier with one part has no tabs.
test('a tier with one part has no tabs', () => {
  show()
  expect(within(panel()).queryByRole('tablist')).toBeNull()
})

// Checks the Other walkthroughs row lists every tier up to the round's but the one showing, by name, and a pick calls onTier.
test('the Other walkthroughs row lists the other tiers and calls onTier', async () => {
  const { onTier } = show({ tier: 3, maxTier: 4 })
  const row = within(panel()).getByRole('group', { name: 'Other walkthroughs' })
  expect(within(row).getAllByRole('button').map((b) => b.textContent)).toEqual(['Basics', 'Decisions', 'Lists'])
  await userEvent.setup().click(within(row).getByRole('button', { name: 'Decisions' }))
  expect(onTier).toHaveBeenCalledWith(2)
})

// Checks a panel with no other tier to offer leaves the row out.
test('the Other walkthroughs row is left out when there is no other tier', () => {
  show({ tier: 1, maxTier: 1 })
  expect(within(panel()).queryByRole('group', { name: 'Other walkthroughs' })).toBeNull()
})

// Checks a tier picked from the row starts at its first step with focus on its heading, since the pressed button goes.
test('a new tier starts at step 1 and, picked from the row, takes focus to the heading', async () => {
  const onTier = vi.fn()
  const onDone = vi.fn()
  const { rerender } = render(<WalkthroughNote tier={3} part={0} maxTier={4} focusOnOpen={false} onTier={onTier} onDone={onDone} />)
  const user = userEvent.setup()
  await user.click(within(panel()).getByRole('button', { name: 'Next' }))
  await user.click(within(panel()).getByRole('button', { name: 'Lists' }))
  rerender(<WalkthroughNote tier={4} part={0} maxTier={4} focusOnOpen={false} onTier={onTier} onDone={onDone} />)
  expect(within(panel()).getByText(`Step 1 of ${WALKTHROUGHS[4].parts[0].steps.length}`)).toBeInTheDocument()
  expect(within(panel()).getByRole('heading', { name: 'Walkthrough: Lists' })).toHaveFocus()
})

// Checks a tier switched from outside, as a new round does, starts at step 1 but leaves focus where it was.
test('a tier switched from outside starts at step 1 and leaves focus alone', async () => {
  const props = { part: 0, maxTier: 4, focusOnOpen: false, onTier: vi.fn(), onDone: vi.fn() }
  const { rerender } = render(<WalkthroughNote tier={3} {...props} />)
  await userEvent.setup().click(within(panel()).getByRole('button', { name: 'Next' }))
  const next = within(panel()).getByRole('button', { name: 'Next' })
  rerender(<WalkthroughNote tier={4} {...props} />)
  expect(within(panel()).getByText(`Step 1 of ${WALKTHROUGHS[4].parts[0].steps.length}`)).toBeInTheDocument()
  expect(within(panel()).getByRole('heading', { name: 'Walkthrough: Lists' })).not.toHaveFocus()
  expect(next).toHaveFocus()
})

// Checks opening from a press puts focus on the heading.
test('with focusOnOpen the heading takes focus', () => {
  show({ focusOnOpen: true })
  expect(within(panel()).getByRole('heading', { name: 'Walkthrough: Loops' })).toHaveFocus()
})

// Checks opening by itself leaves focus where the player had it.
test('without focusOnOpen focus is untouched', () => {
  const before = document.createElement('button')
  document.body.append(before)
  before.focus()
  show()
  expect(before).toHaveFocus()
  before.remove()
})

// Checks the panel is a complementary region named Walkthrough.
test('the panel is a region named Walkthrough', () => {
  show()
  expect(panel().tagName).toBe('ASIDE')
})

// Checks a step's body fades in with full motion and gets no transition class under reduced motion.
test('reduced motion adds no transition class', async () => {
  const { view } = show()
  expect(view.container.querySelector(`.${FADE}`)).not.toBeNull()
  view.unmount()
  document.documentElement.dataset.motion = 'reduced'
  const again = show()
  await userEvent.setup().click(within(panel()).getByRole('button', { name: 'Next' }))
  expect(again.view.container.querySelector(`.${FADE}`)).toBeNull()
})

// Gives the step a top and the moves a bottom, and stands in for the browser's scrolling, returning the stand-in.
function placeStep(stepTop: number, movesBottom: number): ReturnType<typeof vi.fn> {
  const scrolled = vi.fn()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const top = this.classList.contains('walkthrough-moves') ? movesBottom - 44 : stepTop
    return { x: 0, y: top, top, left: 0, right: 300, bottom: top + 44, width: 300, height: 44, toJSON: () => ({}) } as DOMRect
  })
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: scrolled, configurable: true, writable: true })
  return scrolled
}

// Takes the stand-in places and scrolling away again.
function unplaceStep() {
  vi.restoreAllMocks()
  delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView
}

// Checks a step that pushes the moves under the screen brings them back into view, moving no further than that takes, and that opening the panel moves nothing.
test('a step that pushes the moves off screen brings them back into view', async () => {
  const scrolled = placeStep(300, window.innerHeight + 100)
  try {
    show()
    expect(scrolled).not.toHaveBeenCalled()
    await userEvent.setup().click(within(panel()).getByRole('button', { name: 'Next' }))
    expect(scrolled).toHaveBeenCalledTimes(1)
    expect(scrolled.mock.contexts[0]).toHaveClass('walkthrough-moves')
    expect((scrolled.mock.contexts[0] as HTMLElement).style.scrollMarginBottom).toBe('12px')
    expect(scrolled.mock.calls[0]).toMatchObject([{ block: 'nearest' }])
  } finally {
    unplaceStep()
  }
})

// Checks moves that sit behind a row stuck to the foot of a touch screen are brought clear of it, and that a row in the page's flow hides nothing.
test.each([
  ['sticky', 1],
  ['static', 0],
])('moves behind a %s run row are brought clear of it only when it can cover them', async (position, times) => {
  const row = document.createElement('div')
  row.style.position = position
  document.body.append(row)
  const scrolled = placeStep(300, window.innerHeight - 20)
  try {
    show({ stuckRow: { current: row } })
    await userEvent.setup().click(within(panel()).getByRole('button', { name: 'Next' }))
    expect(scrolled).toHaveBeenCalledTimes(times)
    if (times > 0) expect((scrolled.mock.contexts[0] as HTMLElement).style.scrollMarginBottom).toBe('56px')
  } finally {
    unplaceStep()
    row.remove()
  }
})

// Checks the page stays put when the moves are already in view, and when the step is too tall to show whole, so its first lines are never pushed off the top.
test.each([
  ['the moves are in view', 300, window.innerHeight - 20],
  ['the step is taller than the screen', 0, window.innerHeight + 100],
])('a step leaves the page alone when %s', async (_name, stepTop, movesBottom) => {
  const scrolled = placeStep(stepTop, movesBottom)
  try {
    show()
    await userEvent.setup().click(within(panel()).getByRole('button', { name: 'Next' }))
    expect(within(panel()).getByText('Step 2 of 4')).toBeInTheDocument()
    expect(scrolled).not.toHaveBeenCalled()
  } finally {
    unplaceStep()
  }
})

// Checks Basics with a tier to lead on to ends on a button naming that tier, which calls onTier with it.
test('Basics with then leads on to the round tier', async () => {
  const { onTier, onDone } = show({ tier: 1, maxTier: 3, then: 3 })
  const user = userEvent.setup()
  const steps = WALKTHROUGHS[1].parts[0].steps.length
  for (let i = 1; i < steps; i++) await user.click(within(panel()).getByRole('button', { name: 'Next' }))
  expect(within(panel()).queryByRole('button', { name: 'Next' })).toBeNull()
  await user.click(within(panel()).getByRole('button', { name: 'On to Loops' }))
  expect(onTier).toHaveBeenCalledWith(3)
  expect(onDone).not.toHaveBeenCalled()
})

// Checks then is ignored on a tier other than Basics, whose last step still says Got it.
test('then only applies to Basics', async () => {
  show({ tier: 2, maxTier: 3, then: 3 })
  const user = userEvent.setup()
  const steps = WALKTHROUGHS[2].parts[0].steps.length
  for (let i = 1; i < steps; i++) await user.click(within(panel()).getByRole('button', { name: 'Next' }))
  expect(within(panel()).getByRole('button', { name: 'Got it' })).toBeInTheDocument()
})

// Checks the code block is a scroll region only when it overflows, so it is a tab stop only when it needs to be.
test('the code block is not a tab stop when it fits', () => {
  show()
  expect(panel().querySelector('pre')).not.toHaveAttribute('tabindex')
})

// Checks On to Loops, once the screen switches to Loops, moves focus to the new heading, since the pressed button's words change.
test('leading on from Basics moves focus to the new heading', async () => {
  const props = { part: 0, maxTier: 3, focusOnOpen: false, onDone: vi.fn() }
  const onTier = vi.fn()
  const { rerender } = render(<WalkthroughNote tier={1} then={3} onTier={onTier} {...props} />)
  const user = userEvent.setup()
  for (let i = 1; i < WALKTHROUGHS[1].parts[0].steps.length; i++) await user.click(within(panel()).getByRole('button', { name: 'Next' }))
  await user.click(within(panel()).getByRole('button', { name: 'On to Loops' }))
  rerender(<WalkthroughNote tier={3} then={3} onTier={onTier} {...props} />)
  expect(within(panel()).getByRole('heading', { name: 'Walkthrough: Loops' })).toHaveFocus()
})

// Checks a tier picked but never switched to by the screen leaves focus on the player's next press, not the heading.
test('a picked tier the screen never shows pulls no focus later', async () => {
  show({ tier: 3, maxTier: 4 })
  const user = userEvent.setup()
  await user.click(within(panel()).getByRole('button', { name: 'Lists' }))
  await user.click(within(panel()).getByRole('button', { name: 'Next' }))
  expect(within(panel()).getByRole('button', { name: 'Next' })).toHaveFocus()
})

// Checks a quiet Got it shows from the first step, so putting the panel away takes one press, never a walk to the last step.
test('a quiet Got it on the first step puts the panel away in one press', async () => {
  const { onDone } = show()
  const gotIt = within(panel()).getByRole('button', { name: 'Got it' })
  expect(gotIt).toHaveAttribute('data-variant', 'quiet')
  expect(within(panel()).getByRole('button', { name: 'Next' })).toHaveAttribute('data-variant', 'plain')
  await userEvent.setup().click(gotIt)
  expect(onDone).toHaveBeenCalledOnce()
})

// Checks the last step has one Got it, the step's own plain button, with no Next and no quiet copy beside it.
test('the last step has one Got it, as its main button', async () => {
  show()
  const user = userEvent.setup()
  for (let i = 1; i < LOOPS.steps.length; i++) await user.click(within(panel()).getByRole('button', { name: 'Next' }))
  const gotIts = within(panel()).getAllByRole('button', { name: 'Got it' })
  expect(gotIts).toHaveLength(1)
  expect(gotIts[0]).toHaveAttribute('data-variant', 'plain')
  expect(within(panel()).queryByRole('button', { name: 'Next' })).toBeNull()
})

// Checks Basics leading on to a tier keeps On to that tier as its last step's main button, with the quiet Got it still beside it.
test('Basics with then keeps the quiet Got it on its last step', async () => {
  const { onDone } = show({ tier: 1, maxTier: 3, then: 3 })
  const user = userEvent.setup()
  for (let i = 1; i < WALKTHROUGHS[1].parts[0].steps.length; i++) await user.click(within(panel()).getByRole('button', { name: 'Next' }))
  expect(within(panel()).getByRole('button', { name: 'On to Loops' })).toHaveAttribute('data-variant', 'plain')
  const gotIt = within(panel()).getByRole('button', { name: 'Got it' })
  expect(gotIt).toHaveAttribute('data-variant', 'quiet')
  await user.click(gotIt)
  expect(onDone).toHaveBeenCalledOnce()
})

// Checks the code block is a grid whose one column is at least its widest line, so a new line's wash runs the whole width when the code scrolls sideways, and the new label is set at 0.85rem, the size of the note's other small print.
test('the new line wash follows code that scrolls sideways', () => {
  const css = readFileSync('src/screens/typed/walkthrough.css', 'utf8')
  const block = css.match(/\.walkthrough-block \{[^}]*\}/)?.[0] ?? ''
  expect(block).toMatch(/display: grid;/)
  expect(block).toMatch(/grid-template-columns: minmax\(max-content, 1fr\);/)
  const label = css.match(/\.walkthrough-new \{[^}]*\}/)?.[0] ?? ''
  expect(label).toMatch(/font-size: 0\.85rem;/)
})

// Checks the moves read Back, then Next, then the quiet Got it, so the panel's main move comes before the one that puts it away.
test('the moves run Back, Next, then the quiet Got it', async () => {
  show()
  await userEvent.setup().click(within(panel()).getByRole('button', { name: 'Next' }))
  const moves = panel().querySelector('.walkthrough-moves')!
  expect(within(moves as HTMLElement).getAllByRole('button').map((b) => b.textContent)).toEqual(['Back', 'Next', 'Got it'])
})

// Checks on a phone the moves take a full line of their own under the signature, so Next never lands alone on a second line.
test('on a phone the moves take a full line under the signature', () => {
  const css = readFileSync('src/screens/typed/walkthrough.css', 'utf8')
  const start = css.indexOf('@media (max-width: 47.99rem) {\n  .walkthrough-moves {')
  expect(start).toBeGreaterThan(-1)
  const block = css.slice(start, css.indexOf('\n}\n', start))
  expect(block).toContain('flex-basis: 100%;')
  expect(block).toContain('margin-left: 0;')
})
