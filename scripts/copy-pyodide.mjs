/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Postinstall step that copies the Pyodide files the sandbox worker loads into public/pyodide/<version>/, so the site serves Pyodide itself.
 * Decision: Only the five runtime files are copied (loader, Emscripten module, WebAssembly binary, standard library and lock file), and the folder is gitignored, so the copy always matches the pinned npm package; the folder is named for the version so the files can be cached for a year, and anything else in public/pyodide/ is removed so an old version never ships.
 */
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** The Pyodide files the worker needs at runtime. */
const FILES = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']

const source = new URL('../node_modules/pyodide/', import.meta.url)
const root = new URL('../public/pyodide/', import.meta.url)
const version = JSON.parse(readFileSync(new URL('package.json', source), 'utf8')).version
const target = new URL(`${version}/`, root)

// Clears out anything in public/pyodide/ that isn't this version's folder.
function removeOldCopies() {
  mkdirSync(root, { recursive: true })
  for (const name of readdirSync(root)) {
    if (name !== version) rmSync(fileURLToPath(new URL(name, root)), { recursive: true, force: true })
  }
}

// Copies each runtime file from the npm package into public/pyodide/<version>/.
function copyPyodide() {
  removeOldCopies()
  mkdirSync(target, { recursive: true })
  for (const file of FILES) copyFileSync(fileURLToPath(new URL(file, source)), fileURLToPath(new URL(file, target)))
  console.log(`Copied ${FILES.length} Pyodide files to public/pyodide/${version}/`)
}

copyPyodide()
