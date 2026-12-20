/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.0
 * Intent: Tests the load boundary around the game's lazy parts: a part that failed to load gets the load stand-in and one update check, and any other error gets the crash stand-in and is written to the console once.
 * Decision: A part that failed to download and a part whose code broke need different answers: Try again and asking for a newer version only help the first, and on the second Try again would only break again. The boundary tells them apart by the mark the game's loaders put on a failed load, with the browsers' own failed-import messages as a backstop, so these tests throw each kind by hand.
 */
import { render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { LoadBoundary, LoadFailure, isLoadFailure, loadFailed } from '../../src/ui/LoadBoundary.tsx'

// Puts console.error back after each test.
afterEach(() => {
  vi.restoreAllMocks()
})

// A part that throws the given error while it renders.
function Throws({ error }: { error: unknown }): never {
  throw error
}

// Renders the boundary around a part that throws, with plain stand-ins for a failed load and a crash.
function renderBoundary(error: unknown, onError = vi.fn()) {
  render(
    <LoadBoundary fallback={<p>load failed</p>} crashed={<p>crashed</p>} onError={onError}>
      <Throws error={error} />
    </LoadBoundary>,
  )
  return onError
}

// Counts the console.error calls the boundary itself made, leaving out React's own reports.
function boundaryLogs(spy: ReturnType<typeof vi.spyOn>): unknown[][] {
  return spy.mock.calls.filter((call: unknown[]) => call[0] === 'A part of the game broke while it was showing:')
}

// Checks loadFailed wraps the import's error in a LoadFailure that keeps it as the cause, and isLoadFailure knows it.
test('loadFailed marks a failed import as a load failure', () => {
  const cause = new TypeError('Failed to fetch')
  let caught: unknown
  try {
    loadFailed(cause)
  } catch (error) {
    caught = error
  }
  expect(caught).toBeInstanceOf(LoadFailure)
  expect((caught as LoadFailure).cause).toBe(cause)
  expect(isLoadFailure(caught)).toBe(true)
})

// Checks the browsers' own failed-import messages count as load failures, and an ordinary error does not.
test('isLoadFailure knows the browsers failed-import messages', () => {
  expect(isLoadFailure(new TypeError('Failed to fetch dynamically imported module: https://x/a.js'))).toBe(true)
  expect(isLoadFailure(new TypeError('error loading dynamically imported module: https://x/a.js'))).toBe(true)
  expect(isLoadFailure(new TypeError('Importing a module script failed.'))).toBe(true)
  expect(isLoadFailure(new Error('Unable to preload CSS for /assets/a.css'))).toBe(true)
  expect(isLoadFailure(new TypeError("Cannot read properties of undefined (reading 'hp')"))).toBe(false)
  expect(isLoadFailure('a string')).toBe(false)
})

// Checks a part that failed to load shows the load stand-in, asks for the update check once and writes nothing of its own to the console.
test('loadFailureGetsTheLoadNote', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const onError = renderBoundary(new LoadFailure(new TypeError('Failed to fetch')))
  expect(screen.getByText('load failed')).toBeInTheDocument()
  expect(screen.queryByText('crashed')).toBeNull()
  expect(onError).toHaveBeenCalledTimes(1)
  expect(boundaryLogs(log)).toHaveLength(0)
})

// Checks a part that broke while it rendered shows the crash stand-in, never asks for the update check, and writes the error to the console once.
test('renderCrashGetsThePlainNote', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const error = new TypeError("Cannot read properties of undefined (reading 'hp')")
  const onError = renderBoundary(error)
  expect(screen.getByText('crashed')).toBeInTheDocument()
  expect(screen.queryByText('load failed')).toBeNull()
  expect(onError).not.toHaveBeenCalled()
  const logs = boundaryLogs(log)
  expect(logs).toHaveLength(1)
  expect(logs[0][1]).toBe(error)
})
