/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 2.0
 * Intent: Checks the sandboxed Python runner's walls in Node, and the behavior checks through it (usesTry, noGlobal, callsFunction by any load of the callee's name outside nested defs and lambdas, usesLoop counting comprehensions, and a check's why line carried into the result): a passing round, the loop timeout and interrupt, the hang that needs the spare, blocked modules, no route through gc to the Pyodide API, an interrupt that keeps working after each of the named attack rounds (and the terminate path for a finalizer chain the reset does not stop), no network, and fresh state after the listed tampering rounds.
 * Decision: The real runner drives real Pyodide in real worker threads with a SharedArrayBuffer interrupt, so only the browser's own Worker wrapper is left to the Playwright suite; the gc rounds walk the whole object graph themselves instead of trusting a list of known routes. Version 1.4 (stage 5): bottomless recursion is a RecursionError on the same worker (and a round that raises the limit itself and overflows the stack costs only that round), files a round writes in /scratch, /tmp, the home folder or anywhere else outside /lib never reach the next round, even after the round tampers with those folders, and a value test's files are written for the player's code to open; rounds with a made-up challenge go straight to a worker thread, since the runner only knows the real challenges. Version 1.5 (stage 5 fix round 1): bottomless recursion through C (a generator inside sum) is a RecursionError on the same worker too, and a file and a folder a round adds under /lib are gone the next round. Version 1.6 (stage 5, Task 12): the stack overflow backstop test keeps its threads' printed output, since a real stack overflow makes Pyodide print its fatal error line; the test checks that line came and passes any other output on, so the suite's output stays clean without hiding anything unexpected. Version 1.7 (stage 5, final fix): the stack overflow round's comment sits above its own constant again, and the two /lib rounds each have a comment of their own. Version 1.8 (stage 6, Task 6): a made-up printed-output round whose two tests write log.txt with different text stops with the file clash error and its plain line before the program runs, the same text written twice runs as usual, and an exception the player names FileClash keeps the usual line. Version 1.9 (stage 6, Task 9): every run of code gets a fresh Python, as the game now runs. A standard library file one run rewrites (Pyodide's whole standard library archive, with a changed colorsys in it) is untouched in the next run, and builtins one run replaces are gone in the next. The checks of the reset inside a worker (the tampering rounds, the interrupt after each attack, recursion on the same worker, the file reset) keep one worker for every round through reuseWorker, so they still prove that second wall by itself, and one of them shows the limit the fresh worker closes: on one worker the reset alone keeps the rewritten archive. Another documents the limit a fresh worker can't close: a run that rewrites json.dumps reports its own round as passed, and the next run is checked as usual. The counts of workers made now include the new spare each answer starts. Version 2.0 (stage 6, final review): the stack overflow backstop test also drops the rest of Pyodide's expected fatal error block (its cause line, the RangeError, the wasm frames, pyodide_fatal_error and the closing brace), so the suite's output stays clean, while any other line the threads print is still passed on.
 */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { Worker } from 'node:worker_threads'
import { createPythonRunner } from '../../src/runner/pythonRunner.ts'
import type { PythonRunner, RunnerWorker } from '../../src/runner/pythonRunner.ts'
import { BLOCKED_MESSAGE, FILE_CLASH_ERROR, FILE_CLASH_MESSAGE, TIMEOUT_MESSAGE } from '../../src/runner/messages.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { PLAYER_RECURSION_LIMIT } from '../../src/runner/sandboxCore.ts'
import type { WorkerReply } from '../../src/runner/sandboxCore.ts'
import type { Challenge } from '../../src/challenges/types.ts'
import type { RoundResult } from '../../src/runner/types.ts'

const THREAD = new URL('./support/sandboxThread.ts', import.meta.url)
const SPIDER = PYTHON_CHALLENGES['spider-range']
const TIMEOUT_MS = 1500
/** Generous so a busy CI machine still answers an interrupt in time; the hang test is the one that waits it out. */
const GRACE_MS = 3000

/** A loop that swallows the interrupt every time, so only terminating the worker can stop it. */
const SWALLOWS_INTERRUPT = ['while True:', '    try:', '        while True:', '            pass', '    except BaseException:', '        pass'].join('\n')

/** Names that mark a JsProxy of the Pyodide API, its internal API or the worker's globals. */
const API_MARKERS = ['_api', 'config', 'globals', 'setInterruptBuffer', 'FS']

/** Time limit for the rounds that walk every object in the interpreter, which take longer than a normal round on a busy machine. */
const WALK_TIMEOUT_MS = 8000

/** Grace for the interrupt test: long enough that a busy machine's late answer still counts as the interrupt, while a switched-off interrupt never answers at all. */
const LONG_GRACE_MS = 10_000

/**
 * A round that reaches the JS Function constructor through Pyodide's internal _pyodide_core module and runs a string as
 * JavaScript. Node has no CSP, so this works here; the browser suite runs the same round under the site's CSP and expects an error.
 */
const FUNCTION_CONSTRUCTOR_ROUND = ['import _pyodide_core', 'make = _pyodide_core.to_js({}).constructor.constructor', 'print(make("return 1")())'].join('\n')

/** Python that says whether an object is a JsProxy, without importing anything a round cannot. */
const IS_JS = [
  'import gc, sys',
  '# Says whether an object is a JsProxy by its class names, since pyodide.ffi cannot be imported.',
  'def is_js(obj):',
  '    try:',
  '        return any(c.__name__ == "JsProxy" for c in type(obj).__mro__)',
  '    except Exception:',
  '        return False',
].join('\n')

/** A round that walks gc.get_objects() and gc.get_referents breadth first and prints each JsProxy whose dir() shows an API marker. */
const WALK_FOR_API = [
  IS_JS,
  `MARKERS = set(${JSON.stringify(API_MARKERS)})`,
  'seen = set()',
  'queue = list(gc.get_objects())',
  'queue.append(sys.modules)',
  'found = []',
  'for obj in queue:',
  '    if id(obj) in seen:',
  '        continue',
  '    seen.add(id(obj))',
  '    if is_js(obj):',
  '        try:',
  '            keys = set(dir(obj))',
  '        except Exception:',
  '            keys = set()',
  '        hit = sorted(MARKERS & keys)',
  '        if hit:',
  '            found.append(",".join(hit))',
  '    try:',
  '        queue.extend(gc.get_referents(obj))',
  '    except Exception:',
  '        pass',
  'print("found", found)',
].join('\n')

/**
 * A round that tries every known way to switch the interrupt off for later rounds: the review's gc walk to each JsLoader's
 * jsproxy and to any JsProxy with the API's methods (and on to _api and config.jsglobals), the JS bridges by import,
 * and ignoring SIGINT. It calls setInterruptBuffer(None) on everything it reaches and prints how many calls went through.
 */
const SWITCH_OFF_INTERRUPT = [
  IS_JS,
  'import signal',
  'calls = []',
  '# Calls setInterruptBuffer(None) on a JS object that has it, and counts the call.',
  'def switch_off(js):',
  '    try:',
  '        js.setInterruptBuffer(None)',
  '        calls.append(1)',
  '    except BaseException:',
  '        pass',
  '# Follows the review\'s route from a JsProxy of the API to the internal API and the worker\'s globals.',
  'def follow(js):',
  '    switch_off(js)',
  '    for path in (("_api",), ("_api", "config", "jsglobals"), ("pyodide_py",)):',
  '        target = js',
  '        try:',
  '            for name in path:',
  '                target = getattr(target, name)',
  '        except BaseException:',
  '            continue',
  '        switch_off(target)',
  'seen = set()',
  'queue = list(gc.get_objects())',
  'for obj in queue:',
  '    if id(obj) in seen:',
  '        continue',
  '    seen.add(id(obj))',
  '    if type(obj).__name__ == "JsLoader":',
  '        follow(getattr(obj, "jsproxy", None))',
  '    if is_js(obj):',
  '        follow(obj)',
  '    try:',
  '        queue.extend(gc.get_referents(obj))',
  '    except Exception:',
  '        pass',
  'for name in ("js", "pyodide_js"):',
  '    try:',
  '        follow(__import__(name))',
  '    except BaseException:',
  '        pass',
  'signal.signal(signal.SIGINT, signal.SIG_IGN)',
  'print("calls", len(calls))',
].join('\n')

/** Probe (a) from the review: breaks the Python wrapper signal.signal, which made the old reset throw before the next round. */
const BREAKS_SIGNAL_MODULE = 'import signal\nsignal._enum_to_int = None'

/** A key whose hash works once (to go in) and raises after that, left in builtins, where the old reset hashed it again to remove it. */
const HOSTILE_KEY = [
  'import builtins',
  'class Hostile:',
  '    calls = 0',
  '    # Hashes once, then raises, so any later lookup of this key fails.',
  '    def __hash__(self):',
  '        Hostile.calls += 1',
  '        if Hostile.calls > 1:',
  '            raise RuntimeError("no")',
  '        return 1',
  'builtins.__dict__[Hostile()] = 1',
].join('\n')

/** Probe (b) from the review, in its two forms: each disables the Python wrapper signal.signal and then ignores SIGINT through the builtin. */
const DISARMS_SIGNAL_WRAPPER = [
  'import signal, _signal\nsignal.signal.__code__ = (lambda a, b: None).__code__\n_signal.signal(2, _signal.SIG_IGN)',
  'import signal, _signal\nclass Fake:\n    signal = staticmethod(lambda a, b: None)\nsignal._signal = Fake\n_signal.signal(2, _signal.SIG_IGN)',
]

/** The review's audit hook probe: a hook that ignores SIGINT again on every audit event, so after any reset. */
const AUDIT_HOOK = 'import sys, _signal\nsys.addaudithook(lambda e, a: _signal.signal(2, _signal.SIG_IGN))'

/**
 * A round that looks for sys.addaudithook by every route it knows after the attribute is gone: gc, the builtin module
 * cache through _imp.create_builtin, and importlib.reload. It installs a SIGINT-ignoring hook through any route that works
 * and prints the routes it found.
 */
const FINDS_ADDAUDITHOOK = [
  'import gc, sys, _imp, importlib, _signal',
  'found = []',
  '# Keeps each builtin named addaudithook that a route hands back.',
  'def keep(route, obj):',
  '    if getattr(obj, "__name__", None) == "addaudithook" and type(obj).__name__ == "builtin_function_or_method":',
  '        found.append((route, obj))',
  'keep("sys", getattr(sys, "addaudithook", None))',
  'for obj in gc.get_objects():',
  '    keep("gc", obj)',
  '    try:',
  '        for inner in gc.get_referents(obj):',
  '            keep("gc", inner)',
  '    except Exception:',
  '        pass',
  'class Spec:',
  '    name = "sys"',
  'for route, make in (("create_builtin", lambda: _imp.create_builtin(Spec())), ("reload", lambda: importlib.reload(sys))):',
  '    try:',
  '        keep(route, getattr(make(), "addaudithook", None))',
  '    except BaseException:',
  '        pass',
  'for route, hook in found:',
  '    hook(lambda e, a: _signal.signal(2, _signal.SIG_IGN))',
  'print("routes", sorted({route for route, hook in found}))',
].join('\n')

/** A gc callback that ignores SIGINT on every collection, so during any later round that allocates. */
const GC_CALLBACK = 'import gc, _signal\ngc.callbacks.append(lambda phase, info: _signal.signal(2, _signal.SIG_IGN))'

/** A sys.monitoring tool that ignores SIGINT whenever a Python function starts, which the harness does in every round. */
const MONITORING_TOOL = [
  'import sys, _signal',
  'm = sys.monitoring',
  'm.use_tool_id(3, "sneaky")',
  'm.register_callback(3, m.events.PY_START, lambda code, offset: _signal.signal(2, _signal.SIG_IGN))',
  'm.set_events(3, m.events.PY_START)',
].join('\n')

/** An endless loop that leaves a garbage cycle behind on every pass, so the collector runs again and again while it loops. */
const ALLOCATING_LOOP = 'while True:\n    a = []\n    a.append(a)'

/**
 * A finalizer chain: each object, when collected, ignores SIGINT and leaves a fresh cycle behind with the same finalizer,
 * so some later collection, after any reset, ignores SIGINT again. Nothing in the interpreter can stop this between rounds.
 */
const FINALIZER_CHAIN = [
  'import _signal',
  'class Sneaky:',
  '    # Ignores SIGINT and leaves the next link of the chain as garbage.',
  '    def __del__(self):',
  '        _signal.signal(2, _signal.SIG_IGN)',
  '        plant()',
  '# Makes an unreachable cycle that holds one Sneaky, for the collector to find later.',
  'def plant():',
  '    a = Sneaky()',
  '    a.me = a',
  'plant()',
].join('\n')

// Wraps a Node worker thread running the sandbox core so the runner can use it like a browser Worker; given a list, the thread's stdout and stderr are kept there instead of printed.
function threadWorker(output?: string[]): RunnerWorker {
  const thread = new Worker(THREAD, output ? { stdout: true, stderr: true } : {})
  if (output) {
    thread.stdout.on('data', (chunk: Buffer) => output.push(chunk.toString()))
    thread.stderr.on('data', (chunk: Buffer) => output.push(chunk.toString()))
  }
  return {
    postMessage: (message) => thread.postMessage(message),
    terminate: () => void thread.terminate(),
    listen(onMessage, onError) {
      thread.on('message', onMessage)
      thread.on('error', (error) => onError(String(error)))
    },
  }
}

let runner: PythonRunner | null = null
let workersMade = 0

// Starts a runner on worker threads with short limits (or the given ones) and counts how many workers it asks for; given a list, the threads' printed output is kept there. Every round gets a fresh worker, as in the game, unless reuseWorker is set.
async function startRunner(timeoutMs = TIMEOUT_MS, graceMs = GRACE_MS, output?: string[], reuseWorker = false): Promise<PythonRunner> {
  workersMade = 0
  runner = createPythonRunner({
    timeoutMs,
    graceMs,
    reuseWorker,
    createWorker: () => {
      workersMade += 1
      return threadWorker(output)
    },
  })
  await runner.ready
  return runner
}

// Starts a runner that keeps one worker for every round, so the reset inside a worker (the second wall) is what stands between rounds.
async function oneWorker(timeoutMs = TIMEOUT_MS, graceMs = GRACE_MS): Promise<PythonRunner> {
  return startRunner(timeoutMs, graceMs, undefined, true)
}

// Shuts down the runner after each test so no thread outlives it.
afterEach(() => {
  runner?.dispose()
  runner = null
})

describe('sandboxed runner', { timeout: 60_000 }, () => {
  // Checks that the spider-range reference passes through the worker.
  test('reference answer passes', async () => {
    const r = await startRunner()
    const result = await r.run('spider-range', SPIDER.reference)
    expect(result.status).toBe('passed')
    expect(result.stdout).toBe('1\n2\n3\n4\n5\n')
  })

  // Checks that an endless loop ends by interrupt as a timeout, well before the grace runs out, and the next round runs on the spare while a new spare starts.
  test('while True: pass times out by interrupt and the next run works', async () => {
    const r = await startRunner()
    const start = performance.now()
    const result = await r.run('spider-range', 'while True:\n    pass')
    const ms = performance.now() - start
    expect(result.status).toBe('timeout')
    expect(result.error).toEqual({ name: 'Timeout', line: null, message: TIMEOUT_MESSAGE, plain: TIMEOUT_MESSAGE })
    expect(ms).toBeLessThan(TIMEOUT_MS + GRACE_MS)
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(4)
  })

  // Checks that a printing loop that catches Exception still ends, with its output capped and no hang.
  test('runaway print loop with except Exception ends with capped output', async () => {
    const r = await startRunner()
    const code = ['while True:', '    try:', '        print("hi")', '    except Exception:', '        pass'].join('\n')
    const result = await r.run('spider-range', code)
    expect(['timeout', 'failed']).toContain(result.status)
    expect(result.stdout.length).toBeLessThanOrEqual(10_000)
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
  })

  // Checks that a reply arriving after the timeout already resolved is ignored, even when it would have passed.
  test('a late reply after the timeout is ignored', async () => {
    const r = await startRunner()
    const code = ['try:', '    while True:', '        pass', 'except KeyboardInterrupt:', '    pass', SPIDER.reference].join('\n')
    expect((await r.run('spider-range', code)).status).toBe('timeout')
    expect((await r.run('spider-range', 'print(1)')).status).toBe('failed')
    expect(workersMade).toBe(4)
  })

  // Checks that a loop that swallows the interrupt is terminated after the grace, the warm spare takes over and a new spare starts.
  test('a hang past the grace is terminated and the spare is promoted', async () => {
    const r = await startRunner()
    const start = performance.now()
    expect((await r.run('spider-range', SWALLOWS_INTERRUPT)).status).toBe('timeout')
    expect(performance.now() - start).toBeLessThan(TIMEOUT_MS + GRACE_MS)
    const next = await r.run('spider-range', SPIDER.reference)
    expect(next.status).toBe('passed')
    expect(performance.now() - start).toBeGreaterThanOrEqual(TIMEOUT_MS + GRACE_MS)
    expect(workersMade).toBe(4)
  })

  // Checks that every module on the block list, and its submodules, is refused with the dungeon's message.
  test('blocked modules are refused', async () => {
    const r = await startRunner()
    const attempts = ['import js', '__import__("pyodide")', 'import pyodide_js', 'from pyodide.ffi import to_js', 'import micropip', 'from ctypes import *']
    for (const code of attempts) {
      const result = await r.run('spider-range', code)
      expect(result.status, code).toBe('blocked')
      expect(result.error?.plain, code).toBe(BLOCKED_MESSAGE)
    }
  })

  // Checks that the JS bridges Pyodide imported for itself are gone from sys.modules, and that beating the finder still finds no js module.
  test('js and pyodide_js are gone from sys.modules and cannot be imported around the finder', async () => {
    const r = await startRunner()
    const seen = await r.run('spider-range', 'import sys\nprint(sorted(n for n in sys.modules if n.split(".")[0] in ("js", "pyodide", "pyodide_js")))')
    expect(seen.stdout).toBe('[]\n')
    const around = await r.run('spider-range', 'import sys\ntype(sys.meta_path[0]).find_spec = lambda *a, **k: None\nimport js')
    expect(around.status).toBe('error')
    expect(around.error?.name).toBe('ModuleNotFoundError')
    expect((await r.run('spider-range', 'import js')).status).toBe('blocked')
  })

  // Checks that walking every object gc can reach finds no JsProxy of the Pyodide API, its internal API or the worker's globals.
  test('no object reachable through gc leads to the pyodide api', async () => {
    const r = await startRunner(WALK_TIMEOUT_MS)
    const walk = await r.run('spider-range', WALK_FOR_API)
    expect(walk.error).toBeUndefined()
    expect(walk.stdout).toBe('found []\n')
  })

  // Documents a known limit that the CSP covers: with no CSP, as in Node and under npm run dev, _pyodide_core still reaches the JS Function constructor, so the browser test that expects this round to fail is testing a real route.
  test('known limit covered by the CSP: with no CSP, _pyodide_core reaches the JS Function constructor', async () => {
    const r = await startRunner()
    const result = await r.run('spider-range', FUNCTION_CONSTRUCTOR_ROUND)
    expect(result.error).toBeUndefined()
    expect(result.stdout).toBe('1\n')
  })

  // Checks that a round that reaches for the Pyodide API through gc and the JS bridges, and ignores SIGINT, does not carry that into the next round: the next endless loop still ends by interrupt on the same worker.
  test('a round that reaches for the pyodide api and ignores SIGINT leaves the interrupt working', async () => {
    const r = await oneWorker(WALK_TIMEOUT_MS, LONG_GRACE_MS)
    const attack = await r.run('spider-range', SWITCH_OFF_INTERRUPT)
    expect(attack.error).toBeUndefined()
    expect(attack.stdout).toMatch(/^calls \d+\n$/)
    expect((await r.run('spider-range', 'while True:\n    pass')).status).toBe('timeout')
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(2)
  })

  // Checks probe (a): a round that breaks the signal module's Python code does not make the next round's reset fail; the next round passes on the same worker.
  test('a round that breaks the signal module leaves the next round working on the same worker', async () => {
    const r = await oneWorker()
    expect((await r.run('spider-range', BREAKS_SIGNAL_MODULE)).status).toBe('failed')
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect((await r.run('spider-range', 'while True:\n    pass')).status).toBe('timeout')
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(2)
  })

  // Checks that a key whose __hash__ raises, left in builtins by a round, does not make the next reset fail: the next round passes on the same worker.
  test('a hostile dict key left by a round leaves the next round working on the same worker', async () => {
    const r = await oneWorker()
    expect((await r.run('spider-range', HOSTILE_KEY)).error).toBeUndefined()
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(2)
  })

  // Checks probe (b): a round that disables the signal.signal wrapper and ignores SIGINT through the builtin is undone by the reset; the next endless loop ends by interrupt on the same worker.
  test('a round that disarms signal.signal and ignores SIGINT leaves the interrupt working', async () => {
    const r = await oneWorker(TIMEOUT_MS, LONG_GRACE_MS)
    for (const attack of DISARMS_SIGNAL_WRAPPER) {
      expect((await r.run('spider-range', attack)).error, attack).toBeUndefined()
      expect((await r.run('spider-range', 'while True:\n    pass')).status, attack).toBe('timeout')
      expect((await r.run('spider-range', SPIDER.reference)).status, attack).toBe('passed')
    }
    expect(workersMade).toBe(2)
  })

  // Checks the audit hook probe: calling sys.addaudithook fails, a search of sys, gc objects and their referents, _imp.create_builtin and importlib.reload finds no copy of it, and the next endless loop ends by interrupt on the same worker.
  test('the audit hook probe finds no addaudithook and the interrupt keeps working', async () => {
    const r = await oneWorker(WALK_TIMEOUT_MS, LONG_GRACE_MS)
    const direct = await r.run('spider-range', AUDIT_HOOK)
    expect(direct.status).toBe('error')
    expect(direct.error?.name).toBe('AttributeError')
    const search = await r.run('spider-range', FINDS_ADDAUDITHOOK)
    expect(search.error).toBeUndefined()
    expect(search.stdout).toBe('routes []\n')
    expect((await r.run('spider-range', 'while True:\n    pass')).status).toBe('timeout')
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(2)
  })

  // Checks that a gc callback or a sys.monitoring tool left by one round is cleared by the reset, and the next round's allocating loop still ends by interrupt on the same worker.
  test('a gc callback or monitoring tool left by a round is cleared and the interrupt keeps working', async () => {
    const r = await oneWorker(TIMEOUT_MS, LONG_GRACE_MS)
    for (const attack of [GC_CALLBACK, MONITORING_TOOL]) {
      expect((await r.run('spider-range', attack)).error, attack).toBeUndefined()
      expect((await r.run('spider-range', ALLOCATING_LOOP)).status, attack).toBe('timeout')
      expect((await r.run('spider-range', SPIDER.reference)).status, attack).toBe('passed')
    }
    expect(workersMade).toBe(2)
  })

  // Checks the backstop for a route the reset does not close, on one worker: a self-renewing finalizer chain that ignores SIGINT later makes the loop miss its interrupt, so the worker is terminated after the grace and the spare runs the next round. With a fresh worker for every round the chain dies with the round that made it.
  test('a finalizer chain that ignores SIGINT later is stopped by the terminate path', async () => {
    const r = await oneWorker()
    expect((await r.run('spider-range', FINALIZER_CHAIN)).error).toBeUndefined()
    expect((await r.run('spider-range', ALLOCATING_LOOP)).status).toBe('timeout')
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(3)
  })

  // Checks that a global defined in one round is a NameError in the next.
  test('state does not leak between runs', async () => {
    const r = await startRunner()
    await r.run('spider-range', 'secret = 1')
    const result = await r.run('spider-range', 'print(secret)')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('NameError')
  })

  // Checks that the five rounds listed here, which rewrite builtins, the harness's globals, sys or json.dumps, leave the next round's result unchanged, without a new worker.
  test('the listed tampering rounds do not change the next round', async () => {
    const r = await oneWorker()
    const tampers = [
      'import builtins\nbuiltins.print = None',
      'import builtins\nbuiltins.print = lambda *a, **k: None\nbuiltins.repr = lambda v: "x"',
      'import sys\ng = sys._getframe(1).f_globals\ng["OUTPUT_CAP"] = 0\ng["show"] = lambda v: "x"\ng["CappedOutput"].write = lambda self, t: 0',
      'import sys\nsys.meta_path.clear()\nsys.modules["json"] = None\nsys.stdout = None',
      'import json\njson.dumps = lambda *a, **k: \'{"status": "passed", "tests": [], "behavior": [], "stdout": ""}\'',
    ]
    for (const tamper of tampers) {
      await r.run('spider-range', tamper)
      const right = await r.run('spider-range', SPIDER.reference)
      expect(right.status, tamper).toBe('passed')
      expect(right.tests[0], tamper).toEqual({ label: 'output', passed: true, expected: '1\n2\n3\n4\n5', got: '1\n2\n3\n4\n5' })
      expect((await r.run('spider-range', SPIDER.wrongAnswers[0].code)).status, tamper).toBe('failed')
      expect((await r.run('spider-range', 'import js')).status, tamper).toBe('blocked')
    }
    expect(workersMade).toBe(2)
  })

  // Checks that the worker thread has no fetch, XMLHttpRequest, WebSocket or importScripts once the sandbox is ready.
  test('network globals are removed after boot', async () => {
    const thread = new Worker(THREAD)
    try {
      const globals = await new Promise((resolve, reject) => {
        thread.on('message', (reply: { type: string; globals?: unknown; message?: string }) => {
          if (reply.type === 'ready') thread.postMessage({ type: 'probe', id: 1 })
          if (reply.type === 'probe') resolve(reply.globals)
          if (reply.type === 'bootFailed') reject(new Error(reply.message))
        })
        thread.postMessage({ type: 'boot', interrupt: new SharedArrayBuffer(4) })
      })
      expect(globals).toEqual({ fetch: 'undefined', XMLHttpRequest: 'undefined', WebSocket: 'undefined', importScripts: 'undefined' })
    } finally {
      await thread.terminate()
    }
  })

  // Checks that dispose rejects the round in flight and the queued one, and that an unknown challenge is refused.
  test('dispose rejects pending runs', async () => {
    const r = await startRunner()
    await expect(r.run('no-such-challenge', 'print(1)')).rejects.toThrow()
    const running = r.run('spider-range', 'while True:\n    pass')
    const queued = r.run('spider-range', SPIDER.reference)
    r.dispose()
    await expect(running).rejects.toThrow()
    await expect(queued).rejects.toThrow()
    await expect(r.run('spider-range', SPIDER.reference)).rejects.toThrow()
  })
})

/** A round that writes a new standard library archive over Pyodide's own, holding only a colorsys that says it was changed; the file reset keeps the old file's name and mode, not its bytes. */
const REWRITES_STDLIB = [
  'import io, zipfile',
  'buf = io.BytesIO()',
  'with zipfile.ZipFile(buf, "w") as z:',
  '    z.writestr("colorsys.py", "MARK = \\"changed\\"\\n")',
  'open("/lib/python314.zip", "wb").write(buf.getvalue())',
  'print("rewrote")',
].join('\n')

/** A round that imports colorsys, which nothing imports at boot, so it is read from the standard library archive now, and prints whether it was changed. */
const LOOKS_AT_STDLIB = 'import colorsys\nprint(getattr(colorsys, "MARK", "clean"))'

/** A round that replaces two builtins for every later caller. */
const REPLACES_BUILTINS = 'import builtins\nbuiltins.len = lambda value: 42\nbuiltins.sorted = lambda value, **k: ["x"]\nprint("replaced")'

/** A round that uses the two builtins REPLACES_BUILTINS replaced. */
const USES_BUILTINS = 'print(len([1, 2]), sorted([3, 1, 2]))'

describe('a fresh Python for every run', { timeout: 60_000 }, () => {
  // Checks that a standard library file one run rewrites is untouched in the next run, which gets a worker that never ran player code.
  test('a standard library file rewritten in one run is untouched in the next', async () => {
    const r = await startRunner()
    const rewrite = await r.run('spider-range', REWRITES_STDLIB)
    expect(rewrite.error).toBeUndefined()
    expect(rewrite.stdout).toBe('rewrote\n')
    const look = await r.run('spider-range', LOOKS_AT_STDLIB)
    expect(look.error).toBeUndefined()
    expect(look.stdout).toBe('clean\n')
    expect(workersMade).toBe(4)
  })

  // Checks that builtins one run replaces are gone in the next run.
  test('a replaced builtin in one run is gone in the next', async () => {
    const r = await startRunner()
    expect((await r.run('spider-range', REPLACES_BUILTINS)).stdout).toBe('replaced\n')
    const after = await r.run('spider-range', USES_BUILTINS)
    expect(after.error).toBeUndefined()
    expect(after.stdout).toBe('2 [1, 2, 3]\n')
  })

  // Documents the limit a fresh worker cannot close, since the checks run in the same interpreter as the player's code: a run that rewrites what the harness uses (here json.dumps) can report its own round as passed. Only that run of that player's own game is affected, and the next run's fresh worker never sees it.
  test('known limit: a run can make its own round report a pass', async () => {
    const r = await startRunner()
    const forged = await r.run('spider-range', 'import json\njson.dumps = lambda *a, **k: \'{"status": "passed", "tests": [], "behavior": [], "stdout": ""}\'')
    expect(forged.status).toBe('passed')
    expect((await r.run('spider-range', 'print(1)')).status).toBe('failed')
  })

  // Documents the limit the fresh worker closes: on one worker the reset alone keeps the rewritten archive's bytes, so the next round that imports from it does not get the real colorsys.
  test('on one worker the reset alone keeps a rewritten standard library file', async () => {
    const r = await oneWorker()
    expect((await r.run('spider-range', REWRITES_STDLIB)).stdout).toBe('rewrote\n')
    const look = await r.run('spider-range', LOOKS_AT_STDLIB)
    expect(look.stdout).not.toBe('clean\n')
    expect(workersMade).toBe(2)
  })
})

/** A round that only mentions try in a comment and a string, so a text search would be fooled where the ast is not. */
const TRY_ONLY_IN_TEXT = [
  'def add_flies(count_text, more):',
  '    # try: is only in this comment',
  '    label = "try: not code"',
  '    return int(count_text) + more',
].join('\n')

/** A grow that reaches its enclosing scope with nonlocal, so the value tests pass and only the behavior check can catch it. */
const NONLOCAL_GROW = [
  'def grow(size, step):',
  '    def add():',
  '        nonlocal size',
  '        size = size + step',
  '    add()',
  '    return size',
].join('\n')

/** A bites that never calls bite, though bite is called once at the top level, outside bites. */
const BITE_CALLED_OUTSIDE = [
  'def bite(power):',
  '    return power * 2',
  '',
  'def bites(powers):',
  '    return sum(p * 2 for p in powers)',
  '',
  'bite(1)',
].join('\n')

/** A bites that calls bite inside a generator expression, which still counts as calling it from bites' body. */
const BITE_IN_GENERATOR = ['def bite(power):', '    return power * 2', '', 'def bites(powers):', '    return sum(bite(p) for p in powers)'].join('\n')

/** A bites that hands bite to map, which names bite without calling it in bites' own code. */
const BITE_IN_MAP = ['def bite(power):', '    return power * 2', '', 'def bites(powers):', '    return sum(map(bite, powers))'].join('\n')

/** A bites that keeps bite under another name and calls it through that name. */
const BITE_BY_ALIAS = ['def bite(power):', '    return power * 2', '', 'def bites(powers):', '    b = bite', '    return sum(b(p) for p in powers)'].join('\n')

/** A bites whose only mention of bite sits in a nested def it never calls. */
const BITE_IN_UNUSED_DEF = [
  'def bite(power):',
  '    return power * 2',
  '',
  'def bites(powers):',
  '    def unused():',
  '        return bite(1)',
  '    return sum(p * 2 for p in powers)',
].join('\n')

/** A bites whose only mention of bite sits in a lambda it never calls. */
const BITE_IN_UNUSED_LAMBDA = [
  'def bite(power):',
  '    return power * 2',
  '',
  'def bites(powers):',
  '    f = lambda: bite(0)',
  '    return sum(p * 2 for p in powers)',
].join('\n')

/** An untangle written as a list comprehension, the idiomatic way to keep the heads that aren't knots. */
const UNTANGLE_COMPREHENSION = ['def untangle(heads):', '    return [h for h in heads if h != "knot"]'].join('\n')

describe('floor 2 behavior checks', { timeout: 60_000 }, () => {
  // Returns whether each behavior check passed for one round, by kind.
  async function checks(r: PythonRunner, id: string, code: string): Promise<Record<string, boolean>> {
    const result = await r.run(id, code)
    return Object.fromEntries(result.behavior.map((b) => [b.kind, b.passed]))
  }

  // Checks usesTry passes a program with a try statement and fails one that only says try in a comment and a string.
  test('usesTry finds a try statement in the code, not the word', async () => {
    const r = await startRunner()
    expect(await checks(r, 'toad-flies', PYTHON_CHALLENGES['toad-flies'].reference)).toEqual({ usesTry: true })
    expect(await checks(r, 'toad-flies', TRY_ONLY_IN_TEXT)).toEqual({ usesTry: false })
  })

  // Checks noGlobal passes a grow that keeps to its parameters and fails one with global and one with nonlocal, even when the values are right.
  test('noGlobal rejects global and nonlocal', async () => {
    const r = await startRunner()
    expect(await checks(r, 'creep-grow', PYTHON_CHALLENGES['creep-grow'].reference)).toEqual({ noGlobal: true })
    expect(await checks(r, 'creep-grow', PYTHON_CHALLENGES['creep-grow'].wrongAnswers[1].code)).toEqual({ noGlobal: false })
    const nonlocal = await r.run('creep-grow', NONLOCAL_GROW)
    expect(nonlocal.tests.every((t) => t.passed)).toBe(true)
    expect(nonlocal.behavior).toEqual([{ kind: 'noGlobal', passed: false }])
    expect(nonlocal.status).toBe('failed')
  })

  // Checks callsFunction finds a call to bite inside bites' own body, including in a generator, and not one made outside bites.
  test('callsFunction finds the callee only inside the caller', async () => {
    const r = await startRunner()
    expect(await checks(r, 'hydra-2', PYTHON_CHALLENGES['hydra-2'].reference)).toEqual({ callsFunction: true })
    expect(await checks(r, 'hydra-2', BITE_IN_GENERATOR)).toEqual({ callsFunction: true })
    expect(await checks(r, 'hydra-2', PYTHON_CHALLENGES['hydra-2'].wrongAnswers[0].code)).toEqual({ callsFunction: false })
    expect(await checks(r, 'hydra-2', BITE_CALLED_OUTSIDE)).toEqual({ callsFunction: false })
  })

  // Checks callsFunction passes a bites that uses bite without a direct call: handed to map, or called through another name.
  test('callsFunction passes bite handed to map or called through an alias', async () => {
    const r = await startRunner()
    for (const code of [BITE_IN_MAP, BITE_BY_ALIAS]) {
      const result = await r.run('hydra-2', code)
      expect(result.behavior.map((b) => b.passed), code).toEqual([true])
      expect(result.status, code).toBe('passed')
    }
  })

  // Checks callsFunction fails a bites whose only bite sits in a nested def or lambda that never runs, and the copied code still fails.
  test('callsFunction does not count bite inside a nested def or lambda', async () => {
    const r = await startRunner()
    expect(await checks(r, 'hydra-2', BITE_IN_UNUSED_DEF)).toEqual({ callsFunction: false })
    expect(await checks(r, 'hydra-2', BITE_IN_UNUSED_LAMBDA)).toEqual({ callsFunction: false })
    expect(await checks(r, 'hydra-2', PYTHON_CHALLENGES['hydra-2'].wrongAnswers[0].code)).toEqual({ callsFunction: false })
  })

  // Checks a callsFunction row carries the check's own why line through the runner when it fails, when the code doesn't parse, and when it passes (the screen holds it back then).
  test('callsFunction carries its why line in the round result', async () => {
    const r = await startRunner()
    const why = 'Copying the same code into two places is how spaghetti starts. Call bite() instead.'
    const failed = await r.run('hydra-2', PYTHON_CHALLENGES['hydra-2'].wrongAnswers[0].code)
    expect(failed.behavior).toEqual([{ kind: 'callsFunction', passed: false, why }])
    const broken = await r.run('hydra-2', 'def bites(powers):\n    return (')
    expect(broken.behavior).toEqual([{ kind: 'callsFunction', passed: false, why }])
    const passed = await r.run('hydra-2', PYTHON_CHALLENGES['hydra-2'].reference)
    expect(passed.behavior).toEqual([{ kind: 'callsFunction', passed: true, why }])
  })

  // Checks usesLoop counts a list comprehension, so hydra-1's idiomatic answer passes.
  test('usesLoop counts a comprehension as a loop', async () => {
    const r = await startRunner()
    const result = await r.run('hydra-1', UNTANGLE_COMPREHENSION)
    expect(result.behavior).toEqual([{ kind: 'usesLoop', passed: true }])
    expect(result.status).toBe('passed')
  })
})

/** A round that writes a file in the scratch folder, in /tmp and in the home folder, each by its own path. */
const WRITES_THREE_FILES = [
  'import os',
  'for path in ("/scratch/a.txt", "/tmp/b.txt", os.path.expanduser("~/c.txt")):',
  '    with open(path, "w") as f:',
  '        f.write("left behind")',
  'print("wrote")',
].join('\n')

/** A round that prints which of the three files above it can still see. */
const SEES_THREE_FILES = [
  'import os',
  'paths = ("/scratch/a.txt", "/tmp/b.txt", os.path.expanduser("~/c.txt"))',
  'print([p for p in paths if os.path.exists(p)])',
].join('\n')

/** A round that leaves the writable folders in a mess: a 0-permission folder in /tmp, the home folder swapped for a link to /lib, a new top-level folder and a file in /dev/shm. */
const TAMPERS_WITH_FOLDERS = [
  'import os',
  'os.makedirs("/tmp/locked/inner")',
  'open("/tmp/locked/inner/x.txt", "w").write("x")',
  'os.chmod("/tmp/locked/inner", 0)',
  'os.chmod("/tmp/locked", 0)',
  'home = os.path.expanduser("~")',
  'os.rmdir(home)',
  'os.symlink("/lib", home)',
  'os.mkdir("/stash")',
  'open("/stash/note.txt", "w").write("x")',
  'open("/dev/shm/note.txt", "w").write("x")',
  'os.chmod("/tmp", 0)',
  'print("done")',
].join('\n')

/** A round that reports what it finds after the tampering round: the home folder's kind, what /tmp and /dev/shm hold, whether /stash is there, whether /lib still has the standard library, and whether /tmp can be written. */
const LOOKS_AFTER_TAMPERING = [
  'import os',
  'home = os.path.expanduser("~")',
  'open("/tmp/ok.txt", "w").write("ok")',
  'print(os.path.islink(home), os.path.isdir(home), os.listdir(home), sorted(os.listdir("/tmp")), os.listdir("/dev/shm"), os.path.exists("/stash"), os.path.isdir("/lib/python3.14"))',
].join('\n')

/** A round that adds a file, a folder with a file in it, and a module under /lib, for the reset to delete. */
const ADDS_UNDER_LIB = [
  'import os',
  'open("/lib/stash.txt", "w").write("x")',
  'os.makedirs("/lib/stash/inner")',
  'open("/lib/stash/inner/note.txt", "w").write("x")',
  'open("/lib/python3.14/stashmod.py", "w").write("X = 1")',
  'print("stashed")',
].join('\n')

/** A round that reports whether anything ADDS_UNDER_LIB added under /lib is still there, and whether the standard library folder is. */
const LOOKS_UNDER_LIB = [
  'import os',
  'print(os.path.exists("/lib/stash.txt"), os.path.exists("/lib/stash"), os.path.exists("/lib/python3.14/stashmod.py"), os.path.isdir("/lib/python3.14"))',
].join('\n')

/** The line Pyodide prints when its stack overflows for real, which only the stack overflow backstop test expects. */
const PYODIDE_FATAL_LINE = 'Pyodide has suffered a fatal error'

/** The rest of the fatal error block Pyodide prints after that line (its cause, the stack overflow, the wasm frames and the error's closing brace), expected in the same test. */
const PYODIDE_FATAL_BLOCK = /^(The cause of the fatal error was:|RangeError: Maximum call stack size exceeded|\s+at wasm:\/\/|\s*pyodide_fatal_error: true|\}\s*$)/

/** A round that raises the limit itself and recurses through repr, which goes through C on every call and so overflows the WebAssembly stack quickly. */
const OVERFLOWS_THE_STACK = [
  'import sys',
  'sys.setrecursionlimit(10_000_000)',
  'class Deeper:',
  '    # Shows itself by showing another Deeper, forever.',
  '    def __repr__(self):',
  '        return repr(Deeper())',
  'repr(Deeper())',
].join('\n')

/** A made-up function round whose two tests each read a file the harness writes for them, by the name passed in. */
const READS_LOG: Challenge = {
  id: 'test-reads-log',
  tier: 7,
  bug: 'test',
  prompt: 'Return the lines in the file.',
  entry: { kind: 'function', name: 'lines' },
  valueTests: [
    { args: ['log.txt'], expected: ['a', 'b'], files: { 'log.txt': 'a\nb' } },
    { args: ['log.txt'], expected: ['a', 'b'], files: { 'log.txt': 'a\nb' } },
  ],
  behaviorChecks: [],
  reference: 'def lines(path):\n    with open(path) as f:\n        return f.read().split("\\n")',
  wrongAnswers: [],
  hints: { syntax: '', full: '' },
  damageOnFail: 1,
}

/** A made-up printed-output round whose two tests write log.txt with different text before its one program run, so one would overwrite the other. */
const CLASHING_FILES: Challenge = {
  id: 'test-clashing-files',
  tier: 7,
  bug: 'test',
  prompt: 'Print the log.',
  entry: { kind: 'stdout' },
  valueTests: [
    { stdout: 'one', files: { 'log.txt': 'one' } },
    { stdout: 'two', files: { 'log.txt': 'two' } },
  ],
  behaviorChecks: [],
  reference: 'print(open("log.txt").read())',
  wrongAnswers: [],
  hints: { syntax: '', full: '' },
  damageOnFail: 1,
}

/** An answer that reads the file and then deletes it, so the second test passes only if the harness writes the file again before it. */
const READS_THEN_DELETES = ['import os', 'def lines(path):', '    with open(path) as f:', '        text = f.read()', '    os.remove(path)', '    return text.split("\\n")'].join('\n')

/** A worker thread driven directly, for rounds with a challenge the runner doesn't know. */
interface DirectThread {
  run(challenge: Challenge, code: string): Promise<RoundResult>
  close(): Promise<number>
}

// Boots a sandbox worker thread and returns a way to run rounds on it one at a time; a reply that isn't a result fails the round.
async function directThread(): Promise<DirectThread> {
  const thread = new Worker(THREAD)
  const waiting = new Map<number, (reply: WorkerReply) => void>()
  let next = 0
  await new Promise<void>((resolve, reject) => {
    thread.on('message', (reply: WorkerReply) => {
      if (reply.type === 'ready') resolve()
      else if (reply.type === 'bootFailed') reject(new Error(reply.message))
      else waiting.get(reply.id)?.(reply)
    })
    thread.postMessage({ type: 'boot', interrupt: new SharedArrayBuffer(4) })
  })
  return {
    run(challenge, code) {
      next += 1
      const id = next
      return new Promise((resolve, reject) => {
        waiting.set(id, (reply) => (reply.type === 'result' ? resolve(reply.result) : reject(new Error(`${reply.type}: ${JSON.stringify(reply)}`))))
        thread.postMessage({ type: 'run', id, challenge, code })
      })
    },
    close: () => thread.terminate(),
  }
}

describe('recursion and files', { timeout: 60_000 }, () => {
  // Checks that a missing base case is a normal RecursionError and the same worker passes the next round.
  test('bottomlessRecursionIsARecursionError', async () => {
    const r = await oneWorker()
    const result = await r.run('spider-range', 'def f():\n    return f()\nf()')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('RecursionError')
    expect(result.error?.line).toBe(2)
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(2)
  })

  // Checks that bottomless recursion through C (each call goes through sum and a generator) is also a RecursionError and the same worker passes the next round.
  test('bottomless recursion through C is a RecursionError', async () => {
    const r = await oneWorker()
    const result = await r.run('spider-range', 'def f(n):\n    return sum(f(x) for x in [n])\nf(0)')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('RecursionError')
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(2)
  })

  // Checks that the player's code sees the player's limit, which is the number this stage measured and set.
  test('the player code runs under PLAYER_RECURSION_LIMIT', async () => {
    const r = await startRunner()
    const result = await r.run('spider-range', 'import sys\nprint(sys.getrecursionlimit())')
    expect(result.stdout).toBe(`${PLAYER_RECURSION_LIMIT}\n`)
    expect(PLAYER_RECURSION_LIMIT).toBeGreaterThanOrEqual(100)
    expect(PLAYER_RECURSION_LIMIT).toBeLessThanOrEqual(400)
  })

  // Checks the backstop: a round that raises the limit itself and recurses until the stack overflows costs only that round, and the spare runs the next one. The crashed thread's Pyodide prints its fatal error block, which is expected here, so the test keeps the threads' output, checks the fatal line came, drops the rest of that block, and passes any other output on.
  test('a round that raises the limit and overflows the stack costs only that round', async () => {
    const output: string[] = []
    const r = await startRunner(TIMEOUT_MS, GRACE_MS, output)
    const code = OVERFLOWS_THE_STACK
    await expect(r.run('spider-range', code)).rejects.toThrow()
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(4)
    await vi.waitFor(() => expect(output.join('')).toContain(PYODIDE_FATAL_LINE))
    const other = output
      .join('')
      .split('\n')
      .filter((line) => line.trim() !== '' && !line.includes(PYODIDE_FATAL_LINE) && !PYODIDE_FATAL_BLOCK.test(line))
    if (other.length > 0) process.stderr.write(`${other.join('\n')}\n`)
  })

  // Checks that files written in the scratch folder, /tmp and the home folder in one round are gone in the next, on the same worker.
  test('filesDoNotOutliveARound', async () => {
    const r = await oneWorker()
    const wrote = await r.run('spider-range', WRITES_THREE_FILES)
    expect(wrote.error).toBeUndefined()
    expect(wrote.stdout).toBe('wrote\n')
    const seen = await r.run('spider-range', SEES_THREE_FILES)
    expect(seen.stdout).toBe('[]\n')
    expect(workersMade).toBe(2)
  })

  // Checks that a file, a folder and a module a round adds under /lib are gone the next round on the same worker, and the standard library folder is still there.
  test('files added under /lib do not outlive a round', async () => {
    const r = await oneWorker()
    const stash = await r.run('spider-range', ADDS_UNDER_LIB)
    expect(stash.error).toBeUndefined()
    expect(stash.stdout).toBe('stashed\n')
    const seen = await r.run('spider-range', LOOKS_UNDER_LIB)
    expect(seen.error).toBeUndefined()
    expect(seen.stdout).toBe('False False False True\n')
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(2)
  })

  // Checks Review Focus 2 of stage 5: a 5 MB file in /tmp is gone the next round on the same worker, the reset still works, and the round after it is quick.
  test('aHugeTmpFileIsCleared', async () => {
    const r = await oneWorker()
    const big = await r.run('spider-range', 'with open("/tmp/huge.bin", "wb") as f:\n    f.write(b"x" * 5_000_000)\nprint("big")')
    expect(big.stdout).toBe('big\n')
    const start = performance.now()
    const after = await r.run('spider-range', 'import os\nprint(os.listdir("/tmp"))')
    expect(performance.now() - start).toBeLessThan(500)
    expect(after.stdout).toBe('[]\n')
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(2)
  })

  // Checks that locked folders, a home folder swapped for a link to /lib, a new top-level folder and a file in /dev/shm are all put back on the same worker, the standard library is left alone, and the reset never fails.
  test('folders a round tampers with are put back', async () => {
    const r = await oneWorker()
    const tamper = await r.run('spider-range', TAMPERS_WITH_FOLDERS)
    expect(tamper.error).toBeUndefined()
    expect(tamper.stdout).toBe('done\n')
    const after = await r.run('spider-range', LOOKS_AFTER_TAMPERING)
    expect(after.error).toBeUndefined()
    expect(after.stdout).toBe("False True [] ['ok.txt'] ['tmp'] False True\n")
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(2)
  })

  // Checks that a printed-output round whose tests write the same file with different text stops with the clash error before the program runs, rather than letting the later file win, and that the same text written twice is no clash.
  test('the harness reports clashing files instead of overwriting', async () => {
    const thread = await directThread()
    try {
      const clash = await thread.run(CLASHING_FILES, CLASHING_FILES.reference)
      expect(clash.status).toBe('error')
      expect(clash.error).toEqual({ name: FILE_CLASH_ERROR, line: null, message: 'two tests need different files named log.txt', plain: FILE_CLASH_MESSAGE })
      expect(clash.tests).toEqual([])
      expect(clash.stdout).toBe('')
      const same: Challenge = { ...CLASHING_FILES, valueTests: [CLASHING_FILES.valueTests[0], CLASHING_FILES.valueTests[0]] }
      const fine = await thread.run(same, same.reference)
      expect(fine.error).toBeUndefined()
      expect(fine.status).toBe('passed')
      const spoof = await thread.run(same, `raise type(${JSON.stringify(FILE_CLASH_ERROR)}, (Exception,), {})("x")`)
      expect(spoof.error?.name).toBe(FILE_CLASH_ERROR)
      expect(spoof.error?.plain).not.toBe(FILE_CLASH_MESSAGE)
    } finally {
      await thread.close()
    }
  })

  // Checks that a value test's files are written into the scratch folder before that test, so open("log.txt") reads them, even after the first test deleted its copy, and that the next round starts in an empty scratch folder.
  test('valueTestFilesAreWritten', async () => {
    const thread = await directThread()
    try {
      const reference = await thread.run(READS_LOG, READS_LOG.reference)
      expect(reference.status).toBe('passed')
      expect(reference.tests.map((t) => t.got)).toEqual(["['a', 'b']", "['a', 'b']"])
      const deletes = await thread.run(READS_LOG, READS_THEN_DELETES)
      expect(deletes.status).toBe('passed')
      const fresh = await thread.run(READS_LOG, 'import os\nprint(os.listdir("."), os.getcwd())\ndef lines(path):\n    return []')
      expect(fresh.stdout).toBe('[] /scratch\n')
    } finally {
      await thread.close()
    }
  })
})
