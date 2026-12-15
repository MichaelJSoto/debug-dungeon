/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks Pyodide is served from a folder named for its version, so its files can be cached for a year.
 * Decision: A new Pyodide version gets a new folder and so a new address, which is what makes the year-long cache safe; the version comes from the installed package so the two cannot drift.
 */
import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { PYODIDE_VERSION } from '../../vite.config.ts'

// Reads the installed Pyodide package's version.
function installedVersion(): string {
  return (JSON.parse(readFileSync(new URL('../../node_modules/pyodide/package.json', import.meta.url), 'utf8')) as { version: string }).version
}

// Checks the build uses the installed package's version for the folder name.
test('PYODIDE_VERSION is the installed version', () => {
  expect(PYODIDE_VERSION).toBe(installedVersion())
})

// Checks the postinstall copy put the files in the versioned folder and not the old flat one.
test('postinstall copies Pyodide into public/pyodide/<version>/', () => {
  expect(existsSync(new URL(`../../public/pyodide/${installedVersion()}/pyodide.asm.wasm`, import.meta.url))).toBe(true)
  expect(existsSync(new URL('../../public/pyodide/pyodide.asm.wasm', import.meta.url))).toBe(false)
})
