/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: A Node worker thread that plays the browser worker's part for the sandbox tests, running the same sandbox core on real Pyodide.
 * Decision: Node strips the TypeScript types itself, and one small load hook serves the ?raw Python imports that Vite would otherwise provide, so the thread runs the shipped sandbox code unchanged and passes the core's load options (an empty frozen jsglobals) to loadPyodide exactly as the browser worker does.
 */
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { parentPort } from 'node:worker_threads'

const RAW = '?raw'

registerHooks({
  // Serves a "?raw" import as a module whose default export is the file's text, the way Vite does.
  load(url, context, nextLoad) {
    if (!url.endsWith(RAW)) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -RAW.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})

const { createSandbox, describeNetworkGlobals } = await import('../../../src/runner/sandboxCore.ts')
const { loadPyodide } = await import('pyodide')

const port = parentPort
if (!port) throw new Error('sandboxThread must run as a worker thread')

const handle = createSandbox({
  post: (reply) => port.postMessage(reply),
  scope: globalThis,
  loadPyodide: (options) => loadPyodide(options),
})

// Passes each message to the sandbox, answering the network probe here the way the test build of worker.ts does.
port.on('message', (message: { type: string; id?: number }) => {
  if (message.type === 'probe') {
    port.postMessage({ type: 'probe', id: message.id, globals: describeNetworkGlobals(globalThis) })
    return
  }
  handle(message as Parameters<typeof handle>[0])
})
