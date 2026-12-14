/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Checks the sandboxed Python runner's walls in Node: a passing round, the loop timeout and interrupt, the hang that needs the spare, blocked modules, no network, and fresh state that a tampering round cannot change.
 * Decision: The real runner drives real Pyodide in real worker threads with a SharedArrayBuffer interrupt, so only the browser's own Worker wrapper is left to the Playwright suite.
 */
import { afterEach, describe, expect, test } from 'vitest'
import { Worker } from 'node:worker_threads'
import { createPythonRunner } from '../../src/runner/pythonRunner.ts'
import type { PythonRunner, RunnerWorker } from '../../src/runner/pythonRunner.ts'
import { BLOCKED_MESSAGE, TIMEOUT_MESSAGE } from '../../src/runner/messages.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'

const THREAD = new URL('./support/sandboxThread.ts', import.meta.url)
const SPIDER = PYTHON_CHALLENGES['spider-range']
const TIMEOUT_MS = 1500
/** Generous so a busy CI machine still answers an interrupt in time; the hang test is the one that waits it out. */
const GRACE_MS = 3000

/** A loop that swallows the interrupt every time, so only terminating the worker can stop it. */
const SWALLOWS_INTERRUPT = ['while True:', '    try:', '        while True:', '            pass', '    except BaseException:', '        pass'].join('\n')

// Wraps a Node worker thread running the sandbox core so the runner can use it like a browser Worker.
function threadWorker(): RunnerWorker {
  const thread = new Worker(THREAD)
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

// Starts a runner on worker threads with short limits and counts how many workers it asks for.
async function startRunner(): Promise<PythonRunner> {
  workersMade = 0
  runner = createPythonRunner({
    timeoutMs: TIMEOUT_MS,
    graceMs: GRACE_MS,
    createWorker: () => {
      workersMade += 1
      return threadWorker()
    },
  })
  await runner.ready
  return runner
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

  // Checks that an endless loop ends by interrupt as a timeout, well before the grace runs out, and the same worker runs the next round.
  test('while True: pass times out by interrupt and the next run works', async () => {
    const r = await startRunner()
    const start = performance.now()
    const result = await r.run('spider-range', 'while True:\n    pass')
    const ms = performance.now() - start
    expect(result.status).toBe('timeout')
    expect(result.error).toEqual({ name: 'Timeout', line: null, message: TIMEOUT_MESSAGE, plain: TIMEOUT_MESSAGE })
    expect(ms).toBeLessThan(TIMEOUT_MS + GRACE_MS)
    expect((await r.run('spider-range', SPIDER.reference)).status).toBe('passed')
    expect(workersMade).toBe(2)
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
    expect(workersMade).toBe(2)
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
    expect(workersMade).toBe(3)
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
  test('js and pyodide_js are out of reach even around the finder', async () => {
    const r = await startRunner()
    const seen = await r.run('spider-range', 'import sys\nprint(sorted(n for n in sys.modules if n.split(".")[0] in ("js", "pyodide", "pyodide_js")))')
    expect(seen.stdout).toBe('[]\n')
    const around = await r.run('spider-range', 'import sys\ntype(sys.meta_path[0]).find_spec = lambda *a, **k: None\nimport js')
    expect(around.status).toBe('error')
    expect(around.error?.name).toBe('ModuleNotFoundError')
    expect((await r.run('spider-range', 'import js')).status).toBe('blocked')
  })

  // Checks that a global defined in one round is a NameError in the next.
  test('state does not leak between runs', async () => {
    const r = await startRunner()
    await r.run('spider-range', 'secret = 1')
    const result = await r.run('spider-range', 'print(secret)')
    expect(result.status).toBe('error')
    expect(result.error?.name).toBe('NameError')
  })

  // Checks that rounds which rewrite builtins, the harness's globals, sys or the harness's json module leave the next round's result unchanged, without a new worker.
  test('tampering rounds do not change the next round', async () => {
    const r = await startRunner()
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
      expect(right.tests[0], tamper).toEqual({ label: 'output', passed: true, expected: "'1\\n2\\n3\\n4\\n5'", got: "'1\\n2\\n3\\n4\\n5'" })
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
