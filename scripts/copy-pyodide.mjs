/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Postinstall step that copies the Pyodide files the sandbox worker loads into public/pyodide/, so the site serves Pyodide itself.
 * Decision: Only the five runtime files are copied (loader, Emscripten module, WebAssembly binary, standard library and lock file), and the folder is gitignored, so the copy always matches the pinned npm package.
 */
import { copyFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** The Pyodide files the worker needs at runtime. */
const FILES = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']

const source = new URL('../node_modules/pyodide/', import.meta.url)
const target = new URL('../public/pyodide/', import.meta.url)

// Copies each runtime file from the npm package into public/pyodide/.
function copyPyodide() {
  mkdirSync(target, { recursive: true })
  for (const file of FILES) copyFileSync(fileURLToPath(new URL(file, source)), fileURLToPath(new URL(file, target)))
  console.log(`Copied ${FILES.length} Pyodide files to public/pyodide/`)
}

copyPyodide()
