/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Vitest settings for the unit and Python harness test suites.
 * Decision: Tests run in Node and only from tests/unit and tests/python, so Playwright specs in tests/e2e are never picked up.
 */
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/python/**/*.test.ts'],
  },
})
