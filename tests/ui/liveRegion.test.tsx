/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.1
 * Intent: Checks the hidden live region: it says a line, forgets it a few seconds later, never cuts a newer line short, and leaves no timer behind when it goes.
 * Decision: Fake timers stand in for the wait, so the test moves through the seconds without spending them. The region is rendered alone, since what it says and when it clears doesn't depend on any screen. Version 1.1 (stage 7): a region that is gone leaves no timer behind, which once failed a CI run after every test had passed.
 */
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { announce, CLEAR_AFTER_MS, LiveRegion } from '../../src/ui/LiveRegion.tsx'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

// Says a line and lets the frame it waits for pass.
function say(text: string): void {
  act(() => {
    announce(text)
    vi.advanceTimersByTime(20)
  })
}

// Checks a line is there to be read, then gone, so someone browsing the page later never meets old news under the screen.
test('the live region clears itself after a line has been read', () => {
  render(<LiveRegion />)
  say('Played break.')
  expect(screen.getByRole('status')).toHaveTextContent('Played break.')
  act(() => void vi.advanceTimersByTime(CLEAR_AFTER_MS))
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
})

// Checks the wait starts again with each line, so clearing an old one never wipes a new one early.
test('a newer line keeps its full time', () => {
  render(<LiveRegion />)
  say('Played break.')
  act(() => void vi.advanceTimersByTime(CLEAR_AFTER_MS - 1000))
  say('Took back break.')
  act(() => void vi.advanceTimersByTime(CLEAR_AFTER_MS - 1000))
  expect(screen.getByRole('status')).toHaveTextContent('Took back break.')
  act(() => void vi.advanceTimersByTime(1000))
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
})

// Checks a line said just before the page goes away starts no wait of its own: its frame comes after the region is gone, and a timer started then would fire with no page left.
test('a region that is gone starts no timer', () => {
  const { unmount } = render(<LiveRegion />)
  act(() => announce('Played break.'))
  unmount()
  act(() => void vi.advanceTimersByTime(20))
  expect(vi.getTimerCount()).toBe(0)
})
