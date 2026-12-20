/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: Shared setup for the screen tests that run in jsdom.
 * Decision: Adds the jest-dom matchers (toBeInTheDocument and friends) and unmounts every rendered screen after each test so tests never see each other's pages. jsdom has no Web Worker and is not cross-origin isolated, so both are filled in here, the way a real supported browser has them; the screen tests that want an unsupported browser say so through the app's python prop.
 */
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { prefetchScreens, rightAway } from '../../src/app/prefetchScreens.ts'

if (globalThis.Worker === undefined) Object.defineProperty(globalThis, 'Worker', { value: class Worker {}, configurable: true })
Object.defineProperty(globalThis, 'crossOriginIsolated', { value: true, configurable: true })

// Fetches every game screen before the tests run, as the title does in a browser.
await prefetchScreens(undefined, rightAway)

// Removes whatever the last test rendered.
afterEach(() => {
  cleanup()
})
