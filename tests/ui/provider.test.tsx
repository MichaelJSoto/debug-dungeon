/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Checks the game provider: settings reach the page and the save, and a browser that refuses to save shows the note while the game keeps going.
 * Decision: The provider is driven through the real title and settings screens, so these tests cover the wiring a player actually uses.
 */
import { render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import App from '../../src/App.tsx'
import { SAVE_FAILED_NOTE } from '../../src/app/Screens.tsx'
import { memoryStorage } from './support/memoryStorage.ts'

const KEY = 'debug-dungeon:save:v2'

// Clears what the last test put on the root element.
afterEach(() => {
  document.documentElement.removeAttribute('style')
  for (const key of ['theme', 'contrast', 'motion']) delete document.documentElement.dataset[key]
})

// Checks the largest text size lands on the page at once and in the save.
test('changing text size to 1.5 sets --text-scale on the root and writes the save', async () => {
  const user = userEvent.setup()
  const storage = memoryStorage()
  render(<App storage={storage} />)
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  await user.click(screen.getByRole('radio', { name: 'Largest' }))
  await waitFor(() => expect(document.documentElement.style.getPropertyValue('--text-scale')).toBe('1.5'))
  expect(JSON.parse(storage.getItem(KEY)!).settings.textScale).toBe(1.5)
  expect(screen.getByRole('radio', { name: 'Largest' })).toBeChecked()
})

// Checks theme, contrast and motion settings all reach the root element.
test('theme, high contrast and reduce motion reach the root element', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage()} />)
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  await user.click(screen.getByRole('radio', { name: /After hours/ }))
  await user.click(screen.getByRole('checkbox', { name: /High contrast/ }))
  await user.click(screen.getByRole('checkbox', { name: /Reduce motion/ }))
  const root = document.documentElement
  await waitFor(() => expect(root.dataset.theme).toBe('afterHours'))
  expect(root.dataset.contrast).toBe('high')
  expect(root.dataset.motion).toBe('reduced')
  expect(root.style.getPropertyValue('--paper')).toBe('#141312')
})

// Checks a refused write shows the save-failed note and the player can still start the first day.
test('a storage whose setItem throws shows the save failed note and the game keeps going', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage({ refuseWrites: true })} />)
  expect(screen.queryByText(SAVE_FAILED_NOTE)).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  await user.click(screen.getByRole('radio', { name: 'Large' }))
  expect(await screen.findByText(SAVE_FAILED_NOTE)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Done' }))
  await user.click(screen.getByRole('button', { name: 'Start your first day' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'The floor map' })).toBeInTheDocument()
  expect(screen.getByText(SAVE_FAILED_NOTE)).toBeInTheDocument()
})

// Checks a browser with no storage at all shows the note from the start.
test('no storage at all shows the save failed note on the title', () => {
  render(<App storage={null} />)
  expect(screen.getByText(SAVE_FAILED_NOTE)).toBeInTheDocument()
})

// Checks a returning player's stored settings are on the page from the first render.
test('a stored after hours theme is applied on load', async () => {
  const save = {
    version: 2,
    provedTiers: [],
    bankedBounty: 0,
    perks: [],
    v1BankSeen: 0,
    settings: { difficulty: 'beginner', textScale: 1.25, reducedMotion: false, highContrast: false, theme: 'afterHours', sound: true, volume: 'medium' },
  }
  render(<App storage={memoryStorage({ initial: { [KEY]: JSON.stringify(save) } })} />)
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe('afterHours'))
  expect(document.documentElement.style.getPropertyValue('--text-scale')).toBe('1.25')
})

// Checks a player whose browser still holds only the version 1 save keeps their look and gets a version 2 save.
test('a stored version 1 save is moved to version 2 and its theme applied', async () => {
  const v1 = { version: 1, provedTiers: [1], bankedBounty: 30, settings: { difficulty: 'beginner', textScale: 1.5, reducedMotion: false, highContrast: false, theme: 'afterHours' } }
  const v1Text = JSON.stringify(v1)
  const storage = memoryStorage({ initial: { 'debug-dungeon:save:v1': v1Text } })
  render(<App storage={storage} />)
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe('afterHours'))
  expect(document.documentElement.style.getPropertyValue('--text-scale')).toBe('1.5')
  expect(JSON.parse(storage.getItem(KEY)!)).toMatchObject({ version: 2, bankedBounty: 30, v1BankSeen: 30, provedTiers: [1] })
  expect(storage.getItem('debug-dungeon:save:v1')).toBe(v1Text)
  expect(screen.queryByText(SAVE_FAILED_NOTE)).not.toBeInTheDocument()
})
