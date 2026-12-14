/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: The inside of the sandbox worker: boots Pyodide with the interrupt, the import blocker and no network, then runs each round in a freshly reset interpreter.
 * Decision: It never touches browser globals itself (the host passes the post function, the global scope and the Pyodide loader), so the same code runs in the browser worker and in a Node worker thread for tests; state is reset from snapshots held on the JS side and restored with builtin dict and list methods, so Python a round changed cannot undo the reset.
 */
import type { PyodideInterface } from 'pyodide'
import type { PyProxy } from 'pyodide/ffi'
import type { Challenge } from '../challenges/types.ts'
import type { RoundResult } from './types.ts'
import { resetHarness, runChallenge } from './harness.ts'
import { BLOCKED_MESSAGE } from './messages.ts'
import sandboxSource from './sandbox.py?raw'

/** Top-level modules the player's code may never import, with all their submodules. */
export const BLOCKED_MODULES = ['js', 'pyodide', 'pyodide_js', 'ctypes', 'micropip']

/** Worker globals that can reach the network, removed once Pyodide has loaded. */
export const NETWORK_GLOBALS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'importScripts']

/** JS modules Pyodide registers for itself, which would hand Python the worker's globals and the Pyodide API. */
const JS_BRIDGES = ['js', 'pyodide_js']

/** Modules whose namespaces are put back before every round: the interpreter's own, and the ones harness.py imports. */
const RESTORED_MODULES = ['builtins', 'sys', 'json', 'json.decoder', 'json.encoder', 'json.scanner', 'ast', 'contextlib']

/** Lists on sys whose contents are put back before every round (sys.meta_path is rebuilt separately, with a new finder). */
const RESTORED_SYS_LISTS = ['path', 'path_hooks']

/** A Python object reached through a PyProxy; Pyodide types these as any, so this alias only names them. */
type Py = any

/** A small stdout round run once at boot, so the modules harness.py needs are loaded before the snapshot. */
const WARM_UP: Challenge = {
  id: 'sandbox-warm-up',
  tier: 0,
  bug: 'sandbox',
  prompt: '',
  entry: { kind: 'stdout' },
  valueTests: [{ stdout: 'ready' }],
  behaviorChecks: [],
  reference: 'print("ready")',
  wrongAnswers: [],
  hints: { syntax: '', full: '' },
  damageOnFail: 0,
}

/** Messages the runner sends to a sandbox worker. */
export type WorkerRequest =
  | { type: 'boot'; interrupt: SharedArrayBuffer }
  | { type: 'run'; id: number; challenge: Challenge; code: string }

/** Messages a sandbox worker sends back to the runner. */
export type WorkerReply =
  | { type: 'ready' }
  | { type: 'bootFailed'; message: string }
  | { type: 'result'; id: number; result: RoundResult }
  | { type: 'interrupted'; id: number }
  | { type: 'crashed'; id: number; message: string }

/** What the worker wrapper gives the sandbox: where replies go, the global scope to strip, and how to load Pyodide. */
export interface SandboxHost {
  post(reply: WorkerReply): void
  scope: object
  loadPyodide(): Promise<PyodideInterface>
}

/** A dict to put back: the live dict, its items at boot as an immutable tuple, and its keys at boot. */
interface SavedDict {
  target: Py
  items: Py
  keys: Set<string>
}

/** A list to put back: the live list and its items at boot as an immutable tuple. */
interface SavedList {
  target: Py
  items: Py
}

/** A booted sandbox: the interpreter, its interrupt flag and the reset to run before every round. */
interface Session {
  py: PyodideInterface
  interrupt: Int32Array
  reset(): void
}

// Reports what each network global is in the given scope, for the test-build probe.
export function describeNetworkGlobals(scope: object): Record<string, string> {
  return Object.fromEntries(NETWORK_GLOBALS.map((name) => [name, typeof Reflect.get(scope, name)]))
}

// Deletes each network global from the scope and everything up its prototype chain, and pins it to undefined if a copy still shows.
export function removeNetworkGlobals(scope: object): void {
  for (const name of NETWORK_GLOBALS) {
    for (let holder: object | null = scope; holder !== null; holder = Reflect.getPrototypeOf(holder)) {
      Reflect.deleteProperty(holder, name)
    }
    if (Reflect.get(scope, name) !== undefined) {
      Reflect.defineProperty(scope, name, { value: undefined, writable: false, configurable: false })
    }
  }
}

// Takes a snapshot of a dict that can be put back later without running any Python a round could have changed.
function saveDict(tuple: Py, target: Py): SavedDict {
  const keys = new Set<string>()
  for (const key of target) if (typeof key === 'string') keys.add(key)
  return { target, items: tuple(target.items()), keys }
}

// Puts a dict back to its snapshot: the saved values return and any key added since is removed.
function restoreDict(saved: SavedDict): void {
  saved.target.update(saved.items)
  const extra: unknown[] = []
  for (const key of saved.target) if (typeof key !== 'string' || !saved.keys.has(key)) extra.push(key)
  for (const key of extra) {
    saved.target.pop(key)
    if (key !== null && typeof key === 'object') (key as PyProxy).destroy()
  }
}

// Puts a list back to its snapshot contents.
function restoreList(saved: SavedList): void {
  saved.target.clear()
  saved.target.extend(saved.items)
}

// Hides the JS bridges, drops blocked modules Pyodide already imported, warms up the harness and returns the reset that runs before every round.
async function guard(py: PyodideInterface): Promise<() => void> {
  for (const name of JS_BRIDGES) py.unregisterJsModule(name)
  const builtins: Py = py.pyimport('builtins')
  const sys: Py = py.pyimport('sys')
  const { exec, dict, tuple } = builtins
  const sandboxCode = builtins.compile(sandboxSource, 'sandbox.py', 'exec')
  const blocked = tuple(BLOCKED_MODULES)

  // Runs sandbox.py into a new namespace and returns that namespace.
  const loadSandbox = (): Py => {
    const namespace = dict()
    exec(sandboxCode, namespace)
    return namespace
  }

  const boot = loadSandbox()
  boot.get('forget')(blocked)
  boot.destroy()
  const metaPath = sys.meta_path
  const finders = tuple(metaPath)
  await runChallenge(py, WARM_UP, WARM_UP.reference)

  const modules = sys.modules
  const dicts = [saveDict(tuple, modules)]
  for (const name of RESTORED_MODULES) dicts.push(saveDict(tuple, modules.get(name).__dict__))
  const lists = RESTORED_SYS_LISTS.map((name) => ({ target: sys[name], items: tuple(sys[name]) }))
  const { settrace, setprofile, setrecursionlimit } = sys
  const recursionLimit = sys.getrecursionlimit()
  const importerCache = sys.path_importer_cache

  // Puts the interpreter back to its boot snapshot and installs a brand new import blocker in front of Pyodide's own finders.
  return () => {
    for (const saved of dicts) restoreDict(saved)
    for (const saved of lists) restoreList(saved)
    importerCache.clear()
    const namespace = loadSandbox()
    const finderClass = namespace.get('BlockedImport')
    const finder = finderClass(blocked, BLOCKED_MESSAGE)
    metaPath.clear()
    metaPath.append(finder)
    metaPath.extend(finders)
    for (const proxy of [finder, finderClass, namespace]) proxy.destroy()
    settrace(undefined)
    setprofile(undefined)
    setrecursionlimit(recursionLimit)
  }
}

// Loads Pyodide and walls it in, in the order the plan sets: interrupt buffer, import blocker, then no network.
async function boot(host: SandboxHost, interruptBuffer: SharedArrayBuffer): Promise<Session> {
  const py = await host.loadPyodide()
  py.setStdout({ batched: () => {} })
  py.setStderr({ batched: () => {} })
  const interrupt = new Int32Array(interruptBuffer)
  py.setInterruptBuffer(interrupt)
  const reset = await guard(py)
  reset()
  removeNetworkGlobals(host.scope)
  return { py, interrupt, reset }
}

// Says whether an error thrown out of Pyodide is the KeyboardInterrupt the runner's timeout raised.
function isInterrupt(error: unknown): boolean {
  return error instanceof Error && Reflect.get(error, 'type') === 'KeyboardInterrupt'
}

// Runs one round: clears the interrupt flag, resets the interpreter and the harness, then runs the player's code.
async function runRound(host: SandboxHost, session: Session, id: number, challenge: Challenge, code: string): Promise<void> {
  Atomics.store(session.interrupt, 0, 0)
  try {
    session.reset()
    resetHarness(session.py)
    const result = await runChallenge(session.py, challenge, code)
    host.post({ type: 'result', id, result })
  } catch (error) {
    if (isInterrupt(error)) host.post({ type: 'interrupted', id })
    else host.post({ type: 'crashed', id, message: error instanceof Error ? error.message : String(error) })
  }
}

// Returns the worker's message handler: the first boot message loads the sandbox, and each run message runs one round once it is ready.
export function createSandbox(host: SandboxHost): (message: WorkerRequest) => void {
  let session: Session | null = null
  let booting = false
  return (message) => {
    if (message.type === 'boot' && !booting) {
      booting = true
      boot(host, message.interrupt).then(
        (ready) => {
          session = ready
          host.post({ type: 'ready' })
        },
        (error: unknown) => host.post({ type: 'bootFailed', message: error instanceof Error ? error.message : String(error) }),
      )
    } else if (message.type === 'run') {
      if (session) void runRound(host, session, message.id, message.challenge, message.code)
      else host.post({ type: 'crashed', id: message.id, message: 'The sandbox is not ready yet.' })
    }
  }
}
