/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: The browser's sandbox worker: loads the self-hosted Pyodide and passes the runner's messages to the sandbox core.
 * Decision: A thin wrapper over sandboxCore so the walls are tested in Node too; it passes the core's load options (an empty frozen jsglobals) straight to loadPyodide as a second layer, since _pyodide_core can still reach the JS Function constructor and the site's CSP (no 'unsafe-eval', connect-src 'self') is the wall that stops it; the network probe exists only when import.meta.env.MODE is 'test' (the e2e build), so a production build strips it and never answers it.
 */
/// <reference types="vite/client" />
import type { PyodideInterface } from 'pyodide'
import { createSandbox, describeNetworkGlobals } from './sandboxCore.ts'
import type { SandboxLoadOptions, WorkerRequest } from './sandboxCore.ts'

/** Where the postinstall script puts Pyodide's files, in a folder named for its version so the site can cache them for a year. */
const PYODIDE_URL = new URL(`${import.meta.env.BASE_URL}pyodide/${__PYODIDE_VERSION__}/`, self.location.href).href

// Loads Pyodide from the self-hosted copy with the sandbox's settings; the URL is built at runtime so Vite leaves the import alone.
async function loadSelfHostedPyodide(options: SandboxLoadOptions): Promise<PyodideInterface> {
  const pyodide = (await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)) as typeof import('pyodide')
  return pyodide.loadPyodide({ ...options, indexURL: PYODIDE_URL })
}

const handle = createSandbox({
  post: (reply) => self.postMessage(reply),
  scope: self,
  loadPyodide: loadSelfHostedPyodide,
})

// Passes each message to the sandbox; in test builds only, also answers the probe that reports the network globals.
self.onmessage = (event: MessageEvent<WorkerRequest | { type: 'probe'; id: number }>) => {
  const message = event.data
  if (message.type === 'probe') {
    if (import.meta.env.MODE === 'test') self.postMessage({ type: 'probe', id: message.id, globals: describeNetworkGlobals(self) })
    return
  }
  handle(message)
}
