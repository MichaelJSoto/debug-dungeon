/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Types for the values Vite writes into the code at build time.
 * Decision: Declared once here so every file that reads a build value gets the same type, and a typo in a name fails the type check; they sit in declare global because the project treats every file as a module.
 */

declare global {
  /** The installed Pyodide version, set by vite.config.ts. */
  const __PYODIDE_VERSION__: string
  /** This build's version, package version plus short commit, set by vite.config.ts. */
  const __BUILD_VERSION__: string
}

export {}
