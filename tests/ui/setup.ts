/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Shared setup for the screen tests that run in jsdom.
 * Decision: Adds the jest-dom matchers (toBeInTheDocument and friends) and unmounts every rendered screen after each test so tests never see each other's pages.
 */
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Removes whatever the last test rendered.
afterEach(() => {
  cleanup()
})
