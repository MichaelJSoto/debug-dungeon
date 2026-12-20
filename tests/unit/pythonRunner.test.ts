/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.3
 * Intent: Checks how the Python runner treats messages it did not ask for (a late ready or bootFailed from a worker that already booted, and replies whose shape or id match no pending round, a behavior why line that isn't text included) a worker that reports its reset failed, and an interrupt that has to be written again.
 * Decision: A fake worker that answers only when the test says so stands in for the sandbox, so each stray message lands at a known moment without booting Pyodide. Version 1.2 (stage 5): the runner looks each round's challenge up through a lazy load, so rounds asked for in a row must still run in that order, an unknown id is still refused, and a runner disposed during the lookup refuses the round. Version 1.3: the words module is mocked with a switch that makes its load fail, so ready is shown to reject when the challenges can't load; with the switch off every other test uses the real load.
 */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createPythonRunner } from '../../src/runner/pythonRunner.ts'
import type { PythonRunner, RunnerWorker } from '../../src/runner/pythonRunner.ts'
import type { WorkerRequest } from '../../src/runner/sandboxCore.ts'
import type { RoundResult } from '../../src/runner/types.ts'

/** A switch the words mock reads: when on, loading the challenges fails as a dropped download would. */
const wordsLoad = vi.hoisted(() => ({ fail: false }))

// Stands in for the words module: the real load, unless the test has switched it to fail.
vi.mock('../../src/challenges/words.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/challenges/words.ts')>()
  return {
    ...real,
    // Loads every challenge for real, or fails when the switch is on.
    loadChallenges: () => (wordsLoad.fail ? Promise.reject(new Error('The challenge words failed to load.')) : real.loadChallenges()),
  }
})

/** A fake sandbox worker: it boots at once, keeps run requests until the test answers them, and lets the test post anything. */
interface FakeWorker extends RunnerWorker {
  runs: Extract<WorkerRequest, { type: 'run' }>[]
  terminated: boolean
  interrupt: Int32Array | null
  send(message: unknown): void
}

/** The answer the fake gives a round. */
const PASSED: RoundResult = { status: 'passed', tests: [], behavior: [], stdout: 'ok\n' }

// Makes a fake worker that replies ready to its boot message and records every run request.
function fakeWorker(): FakeWorker {
  let deliver: (reply: unknown) => void = () => {}
  const fake: FakeWorker = {
    runs: [],
    terminated: false,
    interrupt: null,
    // Takes a message from the runner: keeps the interrupt flag and answers boot with ready, keeps run requests for the test.
    postMessage(message) {
      if (message.type === 'boot') {
        fake.interrupt = new Int32Array(message.interrupt)
        queueMicrotask(() => deliver({ type: 'ready' }))
      } else fake.runs.push(message)
    },
    // Records that the runner stopped this worker; the fake has no thread to stop.
    terminate() {
      fake.terminated = true
    },
    // Keeps the runner's message handler so the fake can reply.
    listen(onMessage) {
      deliver = onMessage
    },
    // Posts any message to the runner, as a worker could, typed or not.
    send(message) {
      deliver(message)
    },
  }
  return fake
}

let runner: PythonRunner | null = null
let workers: FakeWorker[] = []

// Starts a runner on fake workers (with the given time limits, if any) and waits for its boot.
async function startRunner(limits: { timeoutMs?: number; graceMs?: number } = {}): Promise<PythonRunner> {
  workers = []
  runner = createPythonRunner({
    ...limits,
    createWorker: () => {
      const fake = fakeWorker()
      workers.push(fake)
      return fake
    },
  })
  await runner.ready
  return runner
}

// Lets queued microtasks and the runner's pump run, after waiting the given milliseconds.
async function settle(ms = 0): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

// Answers the active worker's latest run request with a passing result.
function answerLatest(): void {
  const active = workers[0]
  const request = active.runs[active.runs.length - 1]
  active.send({ type: 'result', id: request.id, result: PASSED })
}

// Answers the given worker's latest run request with a passing result.
function answerOn(worker: FakeWorker): void {
  const request = worker.runs[worker.runs.length - 1]
  worker.send({ type: 'result', id: request.id, result: PASSED })
}

// Shuts the runner down after each test so no timer outlives it, and turns the failing words load back off.
afterEach(() => {
  runner?.dispose()
  runner = null
  wordsLoad.fail = false
})

describe('python runner message guard', () => {
  // Checks that a bootFailed posted by the active worker after it booted does not make later rounds fail.
  test('a late bootFailed from a booted worker is ignored', async () => {
    const r = await startRunner()
    workers[0].send({ type: 'bootFailed', message: 'forged' })
    const round = r.run('spider-range', 'print(1)')
    await settle()
    answerLatest()
    await expect(round).resolves.toEqual(PASSED)
    const next = r.run('spider-range', 'print(2)')
    await settle()
    answerLatest()
    await expect(next).resolves.toEqual(PASSED)
    expect(workers).toHaveLength(2)
  })

  // Checks that a second ready, sent while a round runs and after it, neither starts another round nor breaks the next one.
  test('a late ready from a booted worker is ignored', async () => {
    const r = await startRunner()
    const round = r.run('spider-range', 'print(1)')
    await settle()
    workers[0].send({ type: 'ready' })
    await settle()
    expect(workers[0].runs).toHaveLength(1)
    answerLatest()
    await expect(round).resolves.toEqual(PASSED)
    workers[0].send({ type: 'ready' })
    const next = r.run('spider-range', 'print(2)')
    await settle()
    answerLatest()
    await expect(next).resolves.toEqual(PASSED)
  })

  // Checks that messages with no shape, an unknown type, a wrong id or a malformed result leave the pending round waiting for its real answer.
  test('messages that match no pending round are ignored', async () => {
    const r = await startRunner()
    const round = r.run('spider-range', 'print(1)')
    await settle()
    const id = workers[0].runs[0].id
    const stray: unknown[] = [
      null,
      'result',
      42,
      { type: 'bogus', id },
      { type: 'result', id: id + 1, result: PASSED },
      { type: 'result', id: String(id), result: PASSED },
      { type: 'result', id },
      { type: 'result', id, result: null },
      { type: 'result', id, result: { status: 'won', tests: [], behavior: [], stdout: '' } },
      { type: 'result', id, result: { status: 'passed', tests: 'all', behavior: [], stdout: '' } },
      { type: 'result', id, result: { status: 'failed', tests: [], behavior: [{ kind: 'usesLoop', passed: false, why: 7 }], stdout: '' } },
      { type: 'interrupted', id: id + 1 },
      { type: 'crashed', id: id + 1, message: 'forged' },
      { type: 'crashed', id },
    ]
    let settled = false
    round.then(
      () => (settled = true),
      () => (settled = true),
    )
    for (const message of stray) {
      expect(() => workers[0].send(message)).not.toThrow()
      await settle()
    }
    expect(settled).toBe(false)
    answerLatest()
    await expect(round).resolves.toEqual(PASSED)
    expect(workers).toHaveLength(2)
  })

  // Checks that a worker whose reset fails before a round is replaced, and the same round then runs on the promoted spare and gets its real result.
  test('a worker that cannot reset is replaced and the round runs on the spare', async () => {
    const r = await startRunner()
    const round = r.run('spider-range', 'print(1)')
    await settle()
    workers[0].send({ type: 'resetFailed', id: workers[0].runs[0].id, message: 'reset broke' })
    await settle()
    expect(workers[0].terminated).toBe(true)
    expect(workers).toHaveLength(3)
    expect(workers[1].runs).toHaveLength(1)
    expect(workers[1].runs[0].code).toBe('print(1)')
    answerOn(workers[1])
    await expect(round).resolves.toEqual(PASSED)
    const next = r.run('spider-range', 'print(2)')
    await settle()
    answerOn(workers[1])
    await expect(next).resolves.toEqual(PASSED)
  })

  // Checks that a round whose reset fails again on the fresh spare is rejected instead of being retried forever, and that worker is replaced too.
  test('a round whose reset fails on the spare as well is rejected', async () => {
    const r = await startRunner()
    const round = r.run('spider-range', 'print(1)')
    await settle()
    workers[0].send({ type: 'resetFailed', id: workers[0].runs[0].id, message: 'reset broke' })
    await settle()
    workers[1].send({ type: 'resetFailed', id: workers[1].runs[0].id, message: 'reset broke again' })
    await expect(round).rejects.toThrow('The Python sandbox failed: reset broke again')
    expect(workers[1].terminated).toBe(true)
    expect(workers).toHaveLength(4)
  })

  // Checks that an interrupt the worker wipes before reading it (Pyodide reads the flag and then clears it, so a write between the two is lost) is written again until the worker answers, and no longer after.
  test('an unanswered interrupt is written again until the worker answers', async () => {
    const r = await startRunner({ timeoutMs: 20, graceMs: 5000 })
    const round = r.run('spider-range', 'while True:\n    pass')
    await expect(round).resolves.toMatchObject({ status: 'timeout' })
    const flag = workers[0].interrupt as Int32Array
    expect(Atomics.load(flag, 0)).toBe(2)
    Atomics.store(flag, 0, 0)
    await settle(200)
    expect(Atomics.load(flag, 0)).toBe(2)
    workers[0].send({ type: 'interrupted', id: workers[0].runs[0].id })
    Atomics.store(flag, 0, 0)
    await settle(200)
    expect(Atomics.load(flag, 0)).toBe(0)
    expect(workers).toHaveLength(2)
  })

  // Checks that rounds asked for in a row reach the worker in that order, even though each looks its challenge up first.
  test('rounds asked for in a row run in that order', async () => {
    const r = await startRunner()
    const first = r.run('spider-range', 'print(1)')
    const second = r.run('bomb-1', 'print(2)')
    await settle()
    expect(workers[0].runs.map((run) => run.code)).toEqual(['print(1)'])
    answerLatest()
    await expect(first).resolves.toEqual(PASSED)
    await settle()
    expect(workers[0].runs.map((run) => [run.challenge.id, run.code])).toEqual([
      ['spider-range', 'print(1)'],
      ['bomb-1', 'print(2)'],
    ])
    answerLatest()
    await expect(second).resolves.toEqual(PASSED)
  })

  // Checks that an id no challenge has is refused with a plain message, and that a runner disposed while a round looks up its challenge refuses that round.
  test('an unknown id and a dispose during the lookup are refused', async () => {
    const r = await startRunner()
    await expect(r.run('no-such-round', 'print(1)')).rejects.toThrow('No Python challenge with id no-such-round.')
    const round = r.run('spider-range', 'print(1)')
    r.dispose()
    await expect(round).rejects.toThrow('The Python runner has been disposed.')
    expect(workers[0].runs).toHaveLength(0)
  })

  // Checks that ready rejects when the challenge words fail to load, even though the worker boots, so the game shows its load failure and Try again.
  test('readyRejectsWhenChallengeWordsFailToLoad', async () => {
    wordsLoad.fail = true
    workers = []
    runner = createPythonRunner({
      createWorker: () => {
        const fake = fakeWorker()
        workers.push(fake)
        return fake
      },
    })
    await expect(runner.ready).rejects.toThrow('The challenge words failed to load.')
  })
})
