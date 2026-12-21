/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.6
 * Intent: Checks the title screen: the one accent action for new and returning players, the difficulty pick, the settings view, where focus goes, the plain Go to The Repo button, the sound and volume controls, and that a new run starts with the owned perks while the first day never does.
 * Decision: Tests find controls the way a player or screen reader would, by role and name, so a label that goes missing fails here. Version 1.6 (stage 6, Task 1): the Beginner choice's line names all four things Beginner gives, word for word, Student's is unchanged, and New run and the first day both start with the rules marker in the run log.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import { RULES_VERSION } from '../../src/game/actions.ts'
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

// Checks New run opens the difficulty pick on Beginner, each choice says what it changes, and there is still one accent.
test('New run asks for difficulty with Beginner checked', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage({ initial: storedSave([1, 2, 3]) })} />)
  await user.click(screen.getByRole('button', { name: 'New run' }))
  const beginner = screen.getByRole('radio', { name: /Beginner/ })
  expect(beginner).toBeChecked()
  expect(screen.getByRole('radio', { name: /Student/ })).not.toBeChecked()
  expect(beginner).toHaveAccessibleDescription(
    'The syntax hint shows from the start, the full hint is free, a walkthrough opens for each new idea, and you keep 50% of your Bug Bounty when a run ends.',
  )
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
