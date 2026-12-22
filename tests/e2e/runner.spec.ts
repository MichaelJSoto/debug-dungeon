/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.4
 * Intent: Browser checks for the sandboxed Python runner: isolation, a passing round, the loop timeout, capped output, blocked modules, no network, the CSP stopping JavaScript built from a string, no state carried between rounds, bottomless recursion ending as a RecursionError, and a fresh Python for every run.
 * Decision: Every check drives the real worker through the bare runner test page under vite preview, with the site's real headers, and any console error (a CSP block or a 404) fails the test. Version 1.1 (stage 5): the recursion check runs in every browser project that runs this spec (Chrome, Safari's WebKit on a phone, Firefox), since stack sizes differ by browser; its waits are spelled out because it was written where no browser could run it. Version 1.2 (stage 5 fix round 1): the recursion check also recurses through C, a generator inside sum, which uses more of the stack per Python call. Version 1.3 (stage 6, Task 9): every run gets a fresh Python. Two rounds asked for at once both run, in order, and the second finds neither the standard library archive the first rewrote nor the builtins it replaced. Rounds asked one after another as soon as each answers are timed from the ask to the answer, so the wait for a fresh Python is printed for the build notes in Chrome, Safari's WebKit and Firefox; the ceiling is loose for the first CI run and is to be tightened from that number. Version 1.4 (stage 6, Task 13): the ceiling is tightened to 10 seconds from two CI runs, where the slowest round in any browser answered after 4.8 seconds (Safari's WebKit on a phone).
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { BLOCKED_MESSAGE, TIMEOUT_MESSAGE } from '../../src/runner/messages.ts'

const REFERENCE = ['for i in range(1, 6):', '    print(i)'].join('\n')

/** A round that writes a new standard library archive over Pyodide's own, holding only a colorsys that says it was changed, and replaces two builtins. */
const TAMPERS = [
  'import builtins, io, zipfile',
  'buf = io.BytesIO()',
  'with zipfile.ZipFile(buf, "w") as z:',
  '    z.writestr("colorsys.py", "MARK = \\"changed\\"\\n")',
  'open("/lib/python314.zip", "wb").write(buf.getvalue())',
  'builtins.len = lambda value: 42',
  'builtins.sorted = lambda value, **k: ["x"]',
  'print("tampered")',
].join('\n')

/** A round that imports colorsys (read from the standard library archive, since nothing imports it at boot) and uses the two builtins TAMPERS replaced. */
const LOOKS = ['import colorsys', 'print(getattr(colorsys, "MARK", "clean"), len([1, 2]), sorted([3, 1, 2]))'].join('\n')

/**
 * How long a round may take from the ask to the answer when it may wait for a fresh Python to boot. Two CI runs answered the
 * slowest round after 2.3 to 3.5 seconds in Chrome, 2.5 to 3.0 in Firefox and 3.3 to 4.8 in Safari's WebKit on a phone, so
 * 10 seconds leaves room for a slow machine while still catching a boot that has gone wrong.
 */
const FRESH_RUN_MS = 10_000

const consoleErrors = new WeakMap<Page, string[]>()

test.describe.configure({ timeout: 90_000 })

// Collects console errors for each page and opens the runner test page, waiting until Python is ready.
test.beforeEach(async ({ page }) => {
  const errors: string[] = []
  consoleErrors.set(page, errors)
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/tests/e2e/runner.html')
  await page.waitForFunction(() => window.dungeon !== undefined)
  await page.evaluate(() => window.dungeon.ready)
})

// Fails any test whose page logged an error, such as a Content Security Policy block or a missing file.
test.afterEach(async ({ page }) => {
  expect(consoleErrors.get(page)).toEqual([])
})

// Checks that the page can use SharedArrayBuffer, which the interrupt needs.
test('page is cross-origin isolated', async ({ page }) => {
  expect(await page.evaluate(() => self.crossOriginIsolated)).toBe(true)
})

// Checks that the Off-by-One Spider's reference answer passes in the browser worker.
test('reference answer for spider-range passes', async ({ page }) => {
  const result = await page.evaluate((code) => window.dungeon.run('spider-range', code), REFERENCE)
  expect(result.status).toBe('passed')
  expect(result.stdout).toBe('1\n2\n3\n4\n5\n')
})

// Checks that an endless loop is stopped with the friendly message inside 4.5 seconds and the runner still works after.
test('while True: pass resolves as timeout in under 4.5 s and the next run still works', async ({ page }) => {
  const timed = await page.evaluate(async () => {
    const start = performance.now()
    const result = await window.dungeon.run('spider-range', 'while True:\n    pass')
    return { result, ms: performance.now() - start }
  })
  expect(timed.result.status).toBe('timeout')
  expect(timed.result.error?.plain).toBe(TIMEOUT_MESSAGE)
  expect(timed.ms).toBeLessThan(4500)
  const next = await page.evaluate((code) => window.dungeon.run('spider-range', code), REFERENCE)
  expect(next.status).toBe('passed')
})

// Checks that a loop that prints forever ends with capped output and that clicks still land while rounds run.
test('while True: print("hi") resolves as timeout or failed with output capped, page stays responsive (a click handler fires during the run)', async ({ page }) => {
  await page.evaluate(() => {
    void window.dungeon.run('spider-range', 'while True:\n    pass')
  })
  const flood = page.evaluate(() => window.dungeon.run('spider-range', 'while True:\n    print("hi")'))
  await page.click('#poke')
  const result = await flood
  expect(['timeout', 'failed']).toContain(result.status)
  expect(result.stdout.length).toBeLessThanOrEqual(10_000)
  expect(await page.evaluate(() => window.dungeon.clicksWhileBusy)).toBe(1)
})

// Checks that importing the js module is refused with the dungeon's message.
test('import js is blocked', async ({ page }) => {
  const result = await page.evaluate(() => window.dungeon.run('spider-range', 'import js'))
  expect(result.status).toBe('blocked')
  expect(result.error?.plain).toBe(BLOCKED_MESSAGE)
})

// Checks that reaching pyodide through __import__ is refused too.
test('__import__("pyodide") is blocked', async ({ page }) => {
  const result = await page.evaluate(() => window.dungeon.run('spider-range', '__import__("pyodide")'))
  expect(result.status).toBe('blocked')
  expect(result.error?.plain).toBe(BLOCKED_MESSAGE)
})

// Checks, through the test-build-only probe, that the worker has no network functions left.
test('fetch is undefined in the worker', async ({ page }) => {
  const globals = await page.evaluate(() => window.dungeon.workerGlobals())
  expect(globals).toEqual({ fetch: 'undefined', XMLHttpRequest: 'undefined', WebSocket: 'undefined', importScripts: 'undefined' })
})

// Checks that the CSP, which has no unsafe-eval, stops a round from turning a string into JavaScript through Pyodide's internal _pyodide_core module (the Node suite shows the same round succeeds with no CSP).
test('the CSP stops a round from running JavaScript through _pyodide_core', async ({ page }) => {
  const code = ['import _pyodide_core', 'make = _pyodide_core.to_js({}).constructor.constructor', 'print(make("return 1")())'].join('\n')
  const result = await page.evaluate((c) => window.dungeon.run('spider-range', c), code)
  expect(result.status).toBe('error')
  expect(result.stdout).toBe('')
  expect(result.error?.message).toContain('EvalError')
  // Chromium logs the blocked eval as a console error; that message is the expected outcome here, so only it is dropped, in place so later errors still reach the check after the test.
  const errors = consoleErrors.get(page) ?? []
  const others = errors.filter((text) => !text.includes('unsafe-eval'))
  errors.splice(0, errors.length, ...others)
})

// Checks that a name defined in one round is gone in the next.
test('state does not leak between runs', async ({ page }) => {
  await page.evaluate(() => window.dungeon.run('spider-range', 'secret = 1'))
  const result = await page.evaluate(() => window.dungeon.run('spider-range', 'print(secret)'))
  expect(result.status).toBe('error')
  expect(result.error?.name).toBe('NameError')
})

// Checks that a missing base case ends as a normal RecursionError in this browser, plain and through C (a generator inside sum), so the worker survived its own stack to answer, and that the next round passes each time (on a fresh worker, now that every run gets one).
test('recursionErrorKeepsWorkerAlive', async ({ page }) => {
  test.setTimeout(60_000)
  const recursion = await page.evaluate(() => window.dungeon.run('spider-range', 'def f():\n    return f()\nf()'))
  expect(recursion.status).toBe('error')
  expect(recursion.error?.name).toBe('RecursionError')
  expect(recursion.error?.line).toBe(2)
  const next = await page.evaluate((code) => window.dungeon.run('spider-range', code), REFERENCE)
  expect(next.status).toBe('passed')
  const throughC = await page.evaluate(() => window.dungeon.run('spider-range', 'def f(n):\n    return sum(f(x) for x in [n])\nf(0)'))
  expect(throughC.status).toBe('error')
  expect(throughC.error?.name).toBe('RecursionError')
  const after = await page.evaluate((code) => window.dungeon.run('spider-range', code), REFERENCE)
  expect(after.status).toBe('passed')
})

// Checks Review Focus 2 in the browser: two rounds asked for at once both run, in order, each once, and the second runs on a fresh Python, so the archive and builtins the first changed are as they were.
test('two rounds asked at once both run in order, each on a fresh Python', async ({ page }) => {
  const [first, second] = await page.evaluate(([tampers, looks]) => Promise.all([window.dungeon.run('spider-range', tampers), window.dungeon.run('spider-range', looks)]), [TAMPERS, LOOKS])
  expect(first.error).toBeUndefined()
  expect(first.stdout).toBe('tampered\n')
  expect(second.error).toBeUndefined()
  expect(second.stdout).toBe('clean 2 [1, 2, 3]\n')
})

// Times three rounds asked one after another, each as soon as the last answers, from the ask to the answer; the third is the one most likely to wait for a fresh Python to boot. Prints the times for the build notes.
test('the wait for a fresh Python is short', async ({ page }, info) => {
  test.setTimeout(120_000)
  const times = await page.evaluate(async (code) => {
    const ms: number[] = []
    for (let i = 0; i < 3; i += 1) {
      const start = performance.now()
      const result = await window.dungeon.run('spider-range', code)
      if (result.status !== 'passed') throw new Error(`Round ${i + 1} did not pass: ${result.status}`)
      ms.push(Math.round(performance.now() - start))
    }
    return ms
  }, REFERENCE)
  info.annotations.push({ type: 'rounds ask to answer ms', description: times.join(', ') })
  console.log(`Fresh Python in ${info.project.name}: rounds answered after ${times.join(', ')} ms.`)
  for (const ms of times) expect(ms).toBeLessThan(FRESH_RUN_MS)
})
