/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.4
 * Intent: The inside of the sandbox worker: boots Pyodide with the interrupt and the import blocker, removes the network globals, then runs each round in a freshly reset interpreter.
 * Decision: It never touches browser globals itself (the host passes the post function, the global scope and the Pyodide loader), so the same code runs in the browser worker and in a Node worker thread for tests. Before every round the reset restores builtins, the saved modules, sys.meta_path, the SIGINT handler captured at boot, gc callbacks and sys.monitoring, calling only builtins captured at boot and clearing each dict before refilling it, which closes the routes the sandbox tests name; sys.addaudithook is taken away at boot. It does not wall the interpreter off from itself: a round that rewrites stdlib code the harness calls (json, contextlib and the like) can still make a later round skip the interrupt, and then the terminate-and-promote path ends that round; finalizers a round leaves behind are the same case. Either way only the player's own session is affected; a fresh interpreter per round is a later option. If the reset fails the worker says so and is never used again. The empty frozen jsglobals, the JS bridges cut at boot and the deleted network globals are a second layer: _pyodide_core can still build JS objects and reach the Function constructor, so the site's CSP (no 'unsafe-eval', connect-src 'self') is the wall, the e2e suite checks it, and npm run dev (no CSP) is not a sandbox. The interrupt is armed again before every round. Version 1.2 (stage 5): the reset also puts the file system outside /lib and /proc back to its boot snapshot (files.ts), so files a round writes in /tmp, the home folder, the scratch folder or elsewhere outside the standard library are deleted before the next round (within the limit in Version 1.3), and PLAYER_RECURSION_LIMIT, set by harness.py only while the player's code runs, is re-exported here as the sandbox's number. Version 1.3 (stage 5 fix round 1): the file reset also deletes paths a round added under /lib, so only rewriting an existing standard library file outlives a round. The file reset runs from JavaScript and calls none of the JavaScript built-ins a round could replace through _pyodide_core.to_js, but Emscripten's FS code and the interpreter reset after it still do, so a round that swaps one can make that player's later resets miss files or state, and Python can run during the reset; docs/sandboxing.md lists this under the known limit. Version 1.4 (stage 6, Task 9): the runner now ends each worker once its round is answered, so in the game this reset only ever runs on an interpreter that has never run player code, and the limits above can no longer reach a later run; the reset stays as the wall inside each worker, and the sandbox tests still prove it by itself on one worker. No code changed here.
 */
import type { PyodideInterface } from 'pyodide'
import type { PyProxy } from 'pyodide/ffi'
import type { Challenge } from '../challenges/types.ts'
import type { RoundResult } from './types.ts'
import { resetHarness, runChallenge } from './harness.ts'
import { fsOf, restoreFiles, snapshotFiles } from './files.ts'
import { BLOCKED_MESSAGE } from './messages.ts'
import sandboxSource from './sandbox.py?raw'

/** The recursion limit while the player's code runs; measured and explained where harness.ts defines it. */
export { PLAYER_RECURSION_LIMIT } from './harness.ts'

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

/** What Pyodide's own globalThis is to Python: an empty frozen object, so nothing that reaches config.jsglobals or the js module finds the worker's scope. */
export const SANDBOX_JSGLOBALS: object = Object.freeze({})

/** The loadPyodide settings every host must pass on, so the browser worker and the Node test thread boot the same way. */
export interface SandboxLoadOptions {
  jsglobals: object
}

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
  | { type: 'resetFailed'; id: number; message: string }

/** What the worker wrapper gives the sandbox: where replies go, the global scope to strip, and how to load Pyodide with the sandbox's settings. */
export interface SandboxHost {
  post(reply: WorkerReply): void
  scope: object
  loadPyodide(options: SandboxLoadOptions): Promise<PyodideInterface>
}

/** A dict or list to put back: the live container and its items at boot as an immutable tuple. */
interface Saved {
  target: Py
  items: Py
}

/** sys.monitoring tool ids a round may claim (6 and 7 are the interpreter's own, for setprofile and settrace). */
const MONITORING_TOOLS = [0, 1, 2, 3, 4, 5]

/** A booted sandbox: the interpreter, its interrupt flag, the reset to run before every round, and whether a reset has failed (then no round may run here again). */
interface Session {
  py: PyodideInterface
  interrupt: Int32Array
  reset(): void
  broken: boolean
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
function saveDict(tuple: Py, target: Py): Saved {
  return { target, items: tuple(target.items()) }
}

// Puts a dict back to its snapshot: emptied first (which hashes and compares nothing, so no key a round added can run code or raise), then refilled with the boot items, whose keys are all plain strings.
function restoreDict(saved: Saved): void {
  saved.target.clear()
  saved.target.update(saved.items)
}

// Puts a list back to its snapshot contents.
function restoreList(saved: Saved): void {
  saved.target.clear()
  saved.target.extend(saved.items)
}

// Hides the JS bridges, drops blocked modules Pyodide already imported and cuts what still leads to them, warms up the harness, takes away sys.addaudithook and returns the reset that runs before every round.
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
  boot.get('sever')(blocked)
  // The builtin _signal.signal and its SIGINT values, not the Python wrapper signal.signal, whose code and module globals a round can replace.
  const rawSignal: Py = py.pyimport('_signal')
  const { signal: setSignal, SIGINT, default_int_handler: defaultIntHandler } = rawSignal
  const gcCallbacks: Py = py.pyimport('gc').callbacks
  const { clear_tool_id: clearToolId, free_tool_id: freeToolId } = sys.monitoring
  const metaPath = sys.meta_path
  const finders = tuple(metaPath)
  await runChallenge(py, WARM_UP, WARM_UP.reference)
  boot.get('seal')()
  boot.destroy()

  const modules = sys.modules
  const dicts = [saveDict(tuple, modules)]
  for (const name of RESTORED_MODULES) dicts.push(saveDict(tuple, modules.get(name).__dict__))
  const lists = RESTORED_SYS_LISTS.map((name) => ({ target: sys[name], items: tuple(sys[name]) }))
  const { settrace, setprofile, setrecursionlimit } = sys
  const recursionLimit = sys.getrecursionlimit()
  const importerCache = sys.path_importer_cache
  const fs = fsOf(py)
  const files = snapshotFiles(fs)

  // Puts the file system back to its boot snapshot (from JavaScript, through Emscripten's FS; a round that replaced a built-in method can still get Python called here, the known limit), then puts the interpreter back to its boot snapshot, installs a brand new import blocker in front of Pyodide's own finders, then drops the gc callbacks and monitoring tools a round left and gives SIGINT its default handler back, last, so code that runs during the earlier steps cannot re-add a callback or tool, or ignore SIGINT, after they are cleared.
  return () => {
    restoreFiles(fs, files)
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
    gcCallbacks.clear()
    for (const tool of MONITORING_TOOLS) {
      clearToolId(tool)
      freeToolId(tool)
    }
    const previous: unknown = setSignal(SIGINT, defaultIntHandler)
    if (previous !== null && typeof previous === 'object') (previous as PyProxy).destroy()
  }
}

// Clears the interrupt flag and hands Pyodide the runner's buffer again, so a round that swapped or cleared Pyodide's interrupt buffer does not carry that into the next round.
function armInterrupt(py: PyodideInterface, interrupt: Int32Array): void {
  Atomics.store(interrupt, 0, 0)
  py.setInterruptBuffer(interrupt)
}

// Loads Pyodide and walls it in, in the order the plan sets: interrupt buffer, import blocker, then no network.
async function boot(host: SandboxHost, interruptBuffer: SharedArrayBuffer): Promise<Session> {
  const py = await host.loadPyodide({ jsglobals: SANDBOX_JSGLOBALS })
  py.setStdout({ batched: () => {} })
  py.setStderr({ batched: () => {} })
  const interrupt = new Int32Array(interruptBuffer)
  armInterrupt(py, interrupt)
  const reset = await guard(py)
  reset()
  removeNetworkGlobals(host.scope)
  return { py, interrupt, reset, broken: false }
}

// Says whether an error thrown out of Pyodide is the KeyboardInterrupt the runner's timeout raised.
function isInterrupt(error: unknown): boolean {
  return error instanceof Error && Reflect.get(error, 'type') === 'KeyboardInterrupt'
}

// Arms the interrupt again and resets the interpreter and the harness; returns why it failed, or null, and marks the session broken on failure so no round runs here again.
function prepareRound(session: Session): string | null {
  if (session.broken) return 'An earlier reset failed.'
  try {
    armInterrupt(session.py, session.interrupt)
    session.reset()
    resetHarness(session.py)
    return null
  } catch (error) {
    session.broken = true
    return error instanceof Error ? error.message : String(error)
  }
}

// Runs one round: prepares a fresh interpreter (or tells the runner this worker cannot be used, before any player code runs), then runs the player's code.
async function runRound(host: SandboxHost, session: Session, id: number, challenge: Challenge, code: string): Promise<void> {
  const failure = prepareRound(session)
  if (failure !== null) {
    host.post({ type: 'resetFailed', id, message: failure })
    return
  }
  try {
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
