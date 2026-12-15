/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Smoke test that the screen test setup can render the app.
 * Decision: Kept as the first screen test so a broken jsdom or JSX setup fails here with one clear message before any screen test runs.
 */
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'

// Checks the app renders its title as the page's main heading.
test('app renders a level 1 heading named Debug Dungeon', () => {
  render(<App />)
  expect(screen.getByRole('heading', { level: 1, name: 'Debug Dungeon' })).toBeInTheDocument()
})
