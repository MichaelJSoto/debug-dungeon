/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the browser support test: Python rounds need WebAssembly, Web Workers and a cross-origin isolated page, and missing any one of them means no Python.
 * Decision: The check takes the parts of the page it reads as an argument, so every missing part can be tried without a real browser.
 */
import { expect, test } from 'vitest'
import { browserSupport } from '../../src/app/support.ts'

/** A page with everything Python needs. */
const FULL = { WebAssembly: {}, Worker: function Worker() {}, crossOriginIsolated: true }

// Checks a page with all three parts can run Python.
test('a page with WebAssembly, Worker and isolation can run Python', () => {
  expect(browserSupport(FULL)).toEqual({ python: true })
})

// Checks a page without WebAssembly can't run Python.
test('no WebAssembly means no Python', () => {
  expect(browserSupport({ ...FULL, WebAssembly: undefined }).python).toBe(false)
})

// Checks a page without Web Workers can't run Python.
test('no Worker means no Python', () => {
  expect(browserSupport({ ...FULL, Worker: undefined }).python).toBe(false)
})

// Checks a page that isn't cross-origin isolated can't run Python.
test('a page that is not cross-origin isolated has no Python', () => {
  expect(browserSupport({ ...FULL, crossOriginIsolated: false }).python).toBe(false)
  expect(browserSupport({ WebAssembly: {}, Worker: FULL.Worker }).python).toBe(false)
})
