/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 2.1
 * Intent: Checks the title screen: the one accent action for new and returning players, the difficulty pick, the settings view, where focus goes, the plain Go to The Repo button, the sound and volume controls, and that a new run starts with the owned perks while the first day never does.
 * Decision: Tests find controls the way a player or screen reader would, by role and name, so a label that goes missing fails here. Version 1.6 (stage 6, Task 1): the Beginner choice's line names all four things Beginner gives, word for word, Student's is unchanged, and New run and the first day both start with the rules marker in the run log. Version 1.7 (stage 6, Task 11): with a run in progress, the difficulty pick says above Start run that a new run ends it, and both first day buttons ask first, where Back keeps the run; with none saved, nothing extra shows and the first day starts at once. Version 1.8 (stage 6, Task 11): the stylesheet draws the choice controls' own ink edge, dot and fill, read as text since jsdom draws no controls. Version 1.9 (stage 6, Task 11): the Beginner line reads in its tightened form, with all four facts. Version 2.0 (stage 6): both warnings say what a replaced run loses, and a check on the game itself keeps that true. Version 2.1 (stage 7): a returning player's greeting, the note on a run a reload ended, and the high contrast hint are checked word for word.
 */
import { readFileSync } from 'node:fs'
import { render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import { appReducer } from '../../src/app/appState.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { RULES_VERSION } from '../../src/game/actions.ts'
import { initialGame } from '../../src/game/flow.ts'
import { writeRunLog } from '../../src/game/runLog.ts'
import { memoryStorage, storedSave } from './support/memoryStorage.ts'

// Lists the accent buttons on the page by their names.
function accentButtons(): string[] {
  return screen
    .getAllByRole('button')
    .filter((b) => b.dataset.variant === 'accent')
    .map((b) => b.textContent ?? '')
}

// Checks a first visit offers the first day as the only accent action, with skipping as a quiet side path.
test('a new player sees Start your first day as the only accent button', () => {
  render(<App storage={memoryStorage()} />)
  expect(accentButtons()).toEqual(['Start your first day'])
  expect(screen.getByRole('button', { name: 'Skip the tutorial' })).toHaveAttribute('data-variant', 'quiet')
  expect(screen.queryByRole('button', { name: 'New run' })).not.toBeInTheDocument()
})

// Checks a player who finished the first day sees New run instead.
test('a player with tiers 1 to 3 proved sees New run', () => {
  render(<App storage={memoryStorage({ initial: storedSave([1, 2, 3]) })} />)
  expect(accentButtons()).toEqual(['New run'])
  expect(screen.getByRole('button', { name: 'Play the first day again' })).toBeInTheDocument()
})

// Checks a returning player is greeted at their desk, since The Repo is a place of its own with a button further down.
test('a returning player is greeted at their desk, not at The Repo', () => {
  render(<App storage={memoryStorage({ initial: storedSave([1, 2, 3]) })} />)
  expect(screen.getByText('Back at your desk. The bugs moved things around while you were out.')).toBeInTheDocument()
})

// Checks the title says why a run is gone when a reload ended it on its lost round, and says nothing of the kind on a plain visit.
test('the title says how the last run ended when a reload ended it', () => {
  const words = 'Your last run ended when a miss took your last HP. Your share of its Bug Bounty is in the bank.'
  const { unmount } = render(<App storage={memoryStorage()} initial={{ ...initialGame(structuredClone(DEFAULT_SAVE), false), notes: ['runLost'] }} />)
  expect(screen.getByText(words)).toBeInTheDocument()
  unmount()
  render(<App storage={memoryStorage()} />)
  expect(screen.queryByText(words)).toBeNull()
})

// Checks the high contrast hint is true in every theme: on Terminal the ink gets lighter, not darker.
test('the high contrast hint fits a dark theme too', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage()} />)
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  expect(screen.getByRole('checkbox', { name: /High contrast/ })).toHaveAccessibleDescription('Stronger ink and lines.')
})

// Checks New run opens the difficulty pick on Beginner, each choice says what it changes, and there is still one accent.
test('New run asks for difficulty with Beginner checked', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage({ initial: storedSave([1, 2, 3]) })} />)
  await user.click(screen.getByRole('button', { name: 'New run' }))
  const beginner = screen.getByRole('radio', { name: /Beginner/ })
  expect(beginner).toBeChecked()
  expect(screen.getByRole('radio', { name: /Student/ })).not.toBeChecked()
  expect(beginner).toHaveAccessibleDescription('Syntax hint from the start, a free full hint, a walkthrough for each new idea, and you keep 50% of your Bug Bounty.')
  expect(screen.getByRole('radio', { name: /Student/ })).toHaveAccessibleDescription('Hints wait until you ask, and you keep 25% of your Bug Bounty when a run ends.')
  expect(accentButtons()).toEqual(['Start run'])
  expect(screen.getByRole('heading', { name: 'How hard should it be?' })).toHaveFocus()
})

// Checks a new run starts on the difficulty picked and remembers it for next time.
test('Start run begins a run on the picked difficulty', async () => {
  const user = userEvent.setup()
  const storage = memoryStorage()
  render(<App storage={storage} />)
  await user.click(screen.getByRole('button', { name: 'Skip the tutorial' }))
  await user.click(screen.getByRole('radio', { name: /Student/ }))
  await user.click(screen.getByRole('button', { name: 'Start run' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeInTheDocument()
  expect(JSON.parse(storage.getItem('debug-dungeon:save:v2')!).settings.difficulty).toBe('student')
})

// Checks Back from the difficulty pick returns to the title with focus on the button that opened it.
test('Back from the difficulty pick returns focus to its button', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage()} />)
  await user.click(screen.getByRole('button', { name: 'Skip the tutorial' }))
  await user.click(screen.getByRole('button', { name: 'Back' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Skip the tutorial' })).toHaveFocus())
})

// Checks pressing the first day moves focus to the next screen's heading.
test("focus moves to the new screen's heading", async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage()} />)
  await user.click(screen.getByRole('button', { name: 'Start your first day' }))
  const heading = await screen.findByRole('heading', { level: 1, name: 'The floor map' })
  await waitFor(() => expect(heading).toHaveFocus())
})

// Checks every radio and checkbox in the settings has a name a screen reader can read.
test('every settings control has a label', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage()} />)
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  const view = screen.getByRole('heading', { name: 'Settings' }).parentElement!
  const controls = [...within(view).getAllByRole('radio'), ...within(view).getAllByRole('checkbox')]
  expect(controls).toHaveLength(11)
  for (const control of controls) expect(control).toHaveAccessibleName()
  for (const legend of ['Text size', 'Theme', 'Comfort', 'Sound', 'Volume']) expect(within(view).getByRole('group', { name: legend })).toBeInTheDocument()
  expect(accentButtons()).toEqual(['Done'])
})

// Checks Done closes the settings and puts focus back on the Settings button.
test('Done closes the settings and returns focus to Settings', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage()} />)
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  expect(screen.getByRole('heading', { name: 'Settings' })).toHaveFocus()
  await user.click(screen.getByRole('button', { name: 'Done' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Settings' })).toHaveFocus())
  expect(accentButtons()).toEqual(['Start your first day'])
})

// Checks the title starts a new run with the perks the save owns, and the first day without any.
test('Start run passes the owned perks and the first day ignores them', async () => {
  const user = userEvent.setup()
  const stored = storedSave([1, 2, 3])
  const save = JSON.parse(stored['debug-dungeon:save:v2'])
  stored['debug-dungeon:save:v2'] = JSON.stringify({ ...save, perks: ['extraRam', 'warmCache'] })
  const { unmount } = render(<App storage={memoryStorage({ initial: stored })} />)
  await user.click(screen.getByRole('button', { name: 'New run' }))
  await user.click(screen.getByRole('button', { name: 'Start run' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeInTheDocument()
  expect(screen.getByText('HP 45 of 45')).toBeInTheDocument()
  expect(screen.getByText('Bug Bounty 15')).toBeInTheDocument()
  unmount()
  render(<App storage={memoryStorage({ initial: stored })} />)
  await user.click(screen.getByRole('button', { name: 'Play the first day again' }))
  expect(await screen.findByText('HP 40 of 40')).toBeInTheDocument()
})

// Checks the title offers The Repo as a plain button for new and returning players, and the accent stays on the main action.
test('Go to The Repo is a plain button and the accent stays on the main action', () => {
  const { unmount } = render(<App storage={memoryStorage()} />)
  expect(screen.getByRole('button', { name: 'Go to The Repo' })).toHaveAttribute('data-variant', 'plain')
  expect(accentButtons()).toEqual(['Start your first day'])
  unmount()
  render(<App storage={memoryStorage({ initial: storedSave([1, 2, 3]) })} />)
  expect(screen.getByRole('button', { name: 'Go to The Repo' })).toHaveAttribute('data-variant', 'plain')
  expect(accentButtons()).toEqual(['New run'])
})

// Checks New run and the first day both start with today's rules marker, so the run log records the rules the run is played under.
test('New run and the first day start with the rules marker', async () => {
  const user = userEvent.setup()
  const storage = memoryStorage({ initial: storedSave([1, 2, 3]) })
  const { unmount } = render(<App storage={storage} />)
  await user.click(screen.getByRole('button', { name: 'New run' }))
  await user.click(screen.getByRole('button', { name: 'Start run' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Floor 1 map' })).toBeInTheDocument()
  expect(JSON.parse(storage.getItem('debug-dungeon:run:v1')!).actions[0]).toMatchObject({ type: 'startRun', difficulty: 'beginner', rules: RULES_VERSION })
  unmount()
  const fresh = memoryStorage()
  render(<App storage={fresh} />)
  await user.click(screen.getByRole('button', { name: 'Start your first day' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
  expect(JSON.parse(fresh.getItem('debug-dungeon:run:v1')!).actions[0]).toEqual({ type: 'startTutorial', rules: RULES_VERSION })
})

/** What the title says before a start that would end the run in progress: that it ends, and what goes with it. */
const ENDS_RUN = "Starting a new run ends the run you have going. You'll lose its Bug Bounty and any concepts it proved."
const FIRST_DAY_ENDS_RUN = "Starting the first day ends the run you have going. You'll lose its Bug Bounty and any concepts it proved."

// Makes a storage holding a returning player's save and a run in progress, the way a reload finds them.
function savedRunStorage(proved: number[]): Storage {
  const storage = memoryStorage({ initial: storedSave(proved) })
  const run = appReducer({ game: initialGame(structuredClone(DEFAULT_SAVE), false), log: null }, { type: 'startTutorial', rules: RULES_VERSION })
  writeRunLog(storage, run.log!)
  return storage
}

// Checks that with a run in progress the difficulty pick says, above Start run, that a new run ends it; with none saved it says nothing.
test('the difficulty pick says a new run ends the run in progress', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<App storage={savedRunStorage([1, 2, 3])} />)
  await user.click(screen.getByRole('button', { name: 'New run' }))
  const note = screen.getByText(ENDS_RUN)
  expect(note.compareDocumentPosition(screen.getByRole('button', { name: 'Start run' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  unmount()
  render(<App storage={memoryStorage({ initial: storedSave([1, 2, 3]) })} />)
  await user.click(screen.getByRole('button', { name: 'New run' }))
  expect(screen.queryByText(ENDS_RUN)).toBeNull()
})

// Checks the warning is true: a run replaced by a new one banks none of its Bug Bounty and proves none of its concepts in the save, whichever way the new one starts.
test.each([{ type: 'startRun', seed: 'next', difficulty: 'beginner', rules: RULES_VERSION } as const, { type: 'startTutorial', rules: RULES_VERSION } as const])('a run replaced by $type leaves nothing in the save', (start) => {
  const begun = appReducer({ game: initialGame(structuredClone(DEFAULT_SAVE), false), log: null }, { type: 'startRun', seed: 'old', difficulty: 'beginner', rules: RULES_VERSION })
  const earned = { ...begun, game: { ...begun.game, run: { ...begun.game.run!, bounty: 200, provedTiers: [1, 2] } } }
  const next = appReducer(appReducer(earned, { type: 'toTitle' }), start)
  expect(next.game.screen).toBe('map')
  expect(next.game.save.bankedBounty).toBe(0)
  expect(next.game.save.provedTiers).toEqual([])
})

// Checks that with a run in progress, Play the first day again asks first: Back keeps the run with focus on the button, and only Start the first day starts it.
test('with a run in progress the first day asks before it ends the run', async () => {
  const user = userEvent.setup()
  render(<App storage={savedRunStorage([1, 2, 3])} />)
  await user.click(screen.getByRole('button', { name: 'Play the first day again' }))
  expect(screen.getByRole('heading', { level: 2, name: 'Start the first day?' })).toHaveFocus()
  expect(screen.getByText(FIRST_DAY_ENDS_RUN)).toBeInTheDocument()
  expect(accentButtons()).toEqual(['Start the first day'])
  await user.click(screen.getByRole('button', { name: 'Back' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Play the first day again' })).toHaveFocus())
  expect(screen.getByRole('button', { name: 'Continue run' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Play the first day again' }))
  await user.click(screen.getByRole('button', { name: 'Start the first day' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
})

// Checks a player who skipped the first day and has a run going is asked too before Start your first day ends it, and a player with no run saved starts at once.
test('Start your first day asks only when a run is in progress', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<App storage={savedRunStorage([])} />)
  await user.click(screen.getByRole('button', { name: 'Start your first day' }))
  expect(screen.getByText(FIRST_DAY_ENDS_RUN)).toBeInTheDocument()
  unmount()
  render(<App storage={memoryStorage()} />)
  await user.click(screen.getByRole('button', { name: 'Start your first day' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
})

// Returns one rule's body from the shared components stylesheet.
function componentsRule(selector: string): string {
  const css = readFileSync('src/ui/components.css', 'utf8')
  const start = css.indexOf(`\n${selector} {`)
  return start === -1 ? '' : css.slice(start, css.indexOf('}', start))
}

// Checks the radios and checkboxes in the settings and the difficulty pick draw their own ink edge, so an unchecked one stays plain to see on the dark after hours board, where the browser's own control nearly vanished.
test('choice controls draw an ink edge of their own', () => {
  const input = componentsRule('.choice input')
  expect(input).toContain('appearance: none;')
  expect(input).toContain('border: 2px solid var(--ink);')
  expect(componentsRule(".choice input[type='radio']:checked::before")).toContain('background: var(--ink);')
  expect(componentsRule(".choice input[type='checkbox']:checked")).toContain('background: var(--ink);')
})
