/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Checks how the Python runner treats messages it did not ask for: a late ready or bootFailed from a worker that already booted, and replies whose shape or id match no pending round.
 * Decision: A fake worker that answers only when the test says so stands in for the sandbox, so each stray message lands at a known moment without booting Pyodide.
 */
import { afterEach, describe, expect, test } from 'vitest'
import { createPythonRunner } from '../../src/runner/pythonRunner.ts'
import type { PythonRunner, RunnerWorker } from '../../src/runner/pythonRunner.ts'
import type { WorkerRequest } from '../../src/runner/sandboxCore.ts'
import type { RoundResult } from '../../src/runner/types.ts'

/** A fake sandbox worker: it boots at once, keeps run requests until the test answers them, and lets the test post anything. */
interface FakeWorker extends RunnerWorker {
  runs: Extract<WorkerRequest, { type: 'run' }>[]
  send(message: unknown): void
}

/** The answer the fake gives a round. */
const PASSED: RoundResult = { status: 'passed', tests: [], behavior: [], stdout: 'ok\n' }

// Makes a fake worker that replies ready to its boot message and records every run request.
function fakeWorker(): FakeWorker {
  let deliver: (reply: unknown) => void = () => {}
  const fake: FakeWorker = {
    runs: [],
    // Takes a message from the runner: answers boot with ready, keeps run requests for the test.
    postMessage(message) {
      if (message.type === 'boot') queueMicrotask(() => deliver({ type: 'ready' }))
      else fake.runs.push(message)
    },
    // Does nothing: the fake has no thread to stop.
    terminate() {},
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

// Starts a runner on fake workers and waits for its boot.
async function startRunner(): Promise<PythonRunner> {
  workers = []
  runner = createPythonRunner({
    createWorker: () => {
      const fake = fakeWorker()
      workers.push(fake)
      return fake
    },
  })
  await runner.ready
  return runner
}

// Lets queued microtasks and the runner's pump run.
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

// Answers the active worker's latest run request with a passing result.
function answerLatest(): void {
  const active = workers[0]
  const request = active.runs[active.runs.length - 1]
  active.send({ type: 'result', id: request.id, result: PASSED })
}

// Shuts the runner down after each test so no timer outlives it.
afterEach(() => {
  runner?.dispose()
  runner = null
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
})
