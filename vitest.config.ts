/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: Vitest settings for the unit, Python harness and screen test suites.
 * Decision: Two projects keep the fast rule tests in plain Node while only the screen tests pay for a jsdom page; Playwright specs in tests/e2e are never picked up; the build values Vite writes into the code get fixed test values here.
 */
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/** Fixed stand-ins for the values vite.config.ts writes into the code at build time. */
const define = { __BUILD_VERSION__: JSON.stringify('0.0.0+test'), __PYODIDE_VERSION__: JSON.stringify('test') }

export default defineConfig({
  test: {
    projects: [
      {
        define,
        test: {
          name: 'node',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts', 'tests/python/**/*.test.ts'],
        },
      },
      {
        plugins: [react()],
        define,
        test: {
          name: 'ui',
          environment: 'jsdom',
          include: ['tests/ui/**/*.test.tsx'],
          setupFiles: ['tests/ui/setup.ts'],
        },
      },
    ],
  },
})
