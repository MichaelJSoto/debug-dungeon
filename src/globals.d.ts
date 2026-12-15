/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Types for the values Vite writes into the code at build time.
 * Decision: Declared once here so every file that reads a build value gets the same type, and a typo in a name fails the type check.
 */

/** The installed Pyodide version, set by vite.config.ts. */
declare const __PYODIDE_VERSION__: string
