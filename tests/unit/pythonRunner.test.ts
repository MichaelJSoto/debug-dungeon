/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.5
 * Intent: Checks how the Python runner treats messages it did not ask for (a late ready or bootFailed from a worker that already booted, and replies whose shape or id match no pending round, a behavior why line that isn't text included) a worker that reports its reset failed, an interrupt that has to be written again, and the fresh worker each round gets.
 * Decision: A fake worker that answers only when the test says so stands in for the sandbox, so each stray message lands at a known moment without booting Pyodide. Version 1.2 (stage 5): the runner looks each round's challenge up through a lazy load, so rounds asked for in a row must still run in that order, an unknown id is still refused, and a runner disposed during the lookup refuses the round. Version 1.3: the words module is mocked with a switch that makes its load fail, so ready is shown to reject when the challenges can't load; with the switch off every other test uses the real load. Version 1.4 (stage 6, Task 9): a fresh Python for every round. The fake's boot can be held until the test finishes it, or fail, so a round can be made to wait for the worker that takes over. The checks: each round goes to a worker that never ran one, a worker is ended once it answers (a pass or a timeout), two rounds asked back to back both run once each and in order with the second waiting for the new worker's boot, that wait is never a timeout, a worker that fails to boot is replaced and the waiting round still runs while a second failure in a row refuses it, onWaiting says when a round waits, and the tests-only reuseWorker keeps one worker. The older checks now find each round on the worker that took it, and count the new spare each answer starts. Version 1.5 (stage 6, final review): the fake can also fail outright, as a worker's error event would, so a warm spare that fails after its boot is shown to be swapped out and never sent a round, with the next round waiting for a new worker instead of being answered as a timeout.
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

/** A fake sandbox worker: it boots when the test says (at once by default), keeps run requests until the test answers them, and lets the test post anything. */
interface FakeWorker extends RunnerWorker {
  runs: Extract<WorkerRequest, { type: 'run' }>[]
  terminated: boolean
  interrupt: Int32Array | null
  send(message: unknown): void
  finishBoot(): void
  crash(reason: string): void
}

/** How a fake worker's boot goes: ready at once, held until the test calls finishBoot, or failed at once. */
type Boot = 'ready' | 'held' | 'fail'

/** The answer the fake gives a round. */
const PASSED: RoundResult = { status: 'passed', tests: [], behavior: [], stdout: 'ok\n' }

// Makes a fake worker that answers its boot message as the test asked and records every run request.
function fakeWorker(boot: Boot = 'ready'): FakeWorker {
  let deliver: (reply: unknown) => void = () => {}
  let fail: (reason: string) => void = () => {}
  const fake: FakeWorker = {
    runs: [],
    terminated: false,
    interrupt: null,
    // Takes a message from the runner: keeps the interrupt flag and answers boot as asked, keeps run requests for the test.
    postMessage(message) {
      if (message.type === 'boot') {
        fake.interrupt = new Int32Array(message.interrupt)
        if (boot === 'ready') queueMicrotask(() => deliver({ type: 'ready' }))
        if (boot === 'fail') queueMicrotask(() => deliver({ type: 'bootFailed', message: 'no wasm' }))
      } else fake.runs.push(message)
    },
    // Records that the runner stopped this worker; the fake has no thread to stop.
    terminate() {
      fake.terminated = true
    },
    // Keeps the runner's message and error handlers so the fake can reply or fail.
    listen(onMessage, onError) {
      deliver = onMessage
      fail = onError
    },
    // Posts any message to the runner, as a worker could, typed or not.
    send(message) {
      deliver(message)
    },
    // Finishes a held boot.
    finishBoot() {
      deliver({ type: 'ready' })
    },
    // Fails the worker outright, as a browser worker's error event would.
    crash(reason) {
      fail(reason)
    },
  }
  return fake
}

let runner: PythonRunner | null = null
let workers: FakeWorker[] = []

// Starts a runner on fake workers (with the given time limits, if any) and waits for its boot; boots says how each new worker's boot goes, in the order they are made, and every worker past the list boots at once.
async function startRunner(limits: { timeoutMs?: number; graceMs?: number; reuseWorker?: boolean } = {}, boots: Boot[] = []): Promise<PythonRunner> {
  workers = []
  runner = createPythonRunner({
    ...limits,
    createWorker: () => {
      const fake = fakeWorker(boots[workers.length])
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

// Answers the latest run request on the one live worker running a round (a used worker is ended as soon as it answers).
function answerLatest(): void {
  const live = workers.filter((worker) => !worker.terminated && worker.runs.length > 0)
  expect(live).toHaveLength(1)
  answerOn(live[0])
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
    expect(workers).toHaveLength(4)
  })

  // Checks that a second ready, sent while a round runs and by the next worker after it, neither starts another round nor breaks the next one.
  test('a late ready from a booted worker is ignored', async () => {
    const r = await startRunner()
    const round = r.run('spider-range', 'print(1)')
    await settle()
    workers[0].send({ type: 'ready' })
    await settle()
    expect(workers[0].runs).toHaveLength(1)
    answerLatest()
    await expect(round).resolves.toEqual(PASSED)
    workers[1].send({ type: 'ready' })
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
    expect(workers).toHaveLength(3)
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
    answerOn(workers[2])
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
    expect(workers[0].terminated).toBe(true)
    expect(workers).toHaveLength(3)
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
    expect([...workers[0].runs, ...workers[1].runs].map((run) => [run.challenge.id, run.code])).toEqual([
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

describe('a fresh Python for every round', () => {
  // Checks that three rounds in a row each go to a worker that had run nothing before, never to one that already ran a round.
  test('each round runs on a worker that has never run a round', async () => {
    const r = await startRunner()
    for (const code of ['print(1)', 'print(2)', 'print(3)']) {
      const round = r.run('spider-range', code)
      await settle()
      answerLatest()
      await expect(round).resolves.toEqual(PASSED)
    }
    expect(workers.map((worker) => worker.runs.map((run) => run.code))).toEqual([['print(1)'], ['print(2)'], ['print(3)'], [], []])
  })

  // Checks that a worker is ended as soon as it answers, whether the round passed or ran out of time, and a new spare is started each time.
  test('a used worker is terminated after its answer', async () => {
    const r = await startRunner({ timeoutMs: 20, graceMs: 5000 })
    const round = r.run('spider-range', 'print(1)')
    await settle()
    expect(workers[0].terminated).toBe(false)
    answerLatest()
    await expect(round).resolves.toEqual(PASSED)
    expect(workers[0].terminated).toBe(true)
    expect(workers).toHaveLength(3)
    const loop = r.run('spider-range', 'while True:\n    pass')
    await expect(loop).resolves.toMatchObject({ status: 'timeout' })
    expect(workers[1].terminated).toBe(false)
    workers[1].send({ type: 'interrupted', id: workers[1].runs[0].id })
    expect(workers[1].terminated).toBe(true)
    expect(workers).toHaveLength(4)
  })

  // Checks Review Focus 2 in the runner: two rounds asked for back to back both run, in order, once each, the second only after the worker that takes over has booted.
  test('two rounds asked back to back both run, in order, the second after the new worker boots', async () => {
    const r = await startRunner({}, ['ready', 'held'])
    const first = r.run('spider-range', 'print(1)')
    const second = r.run('bomb-1', 'print(2)')
    await settle()
    expect(workers[0].runs.map((run) => run.code)).toEqual(['print(1)'])
    answerLatest()
    await expect(first).resolves.toEqual(PASSED)
    await settle()
    expect(workers[0].terminated).toBe(true)
    expect(workers[1].runs).toEqual([])
    workers[1].finishBoot()
    await settle()
    expect(workers[1].runs.map((run) => [run.challenge.id, run.code])).toEqual([['bomb-1', 'print(2)']])
    answerLatest()
    await expect(second).resolves.toEqual(PASSED)
    expect(workers.flatMap((worker) => worker.runs.map((run) => run.code))).toEqual(['print(1)', 'print(2)'])
  })

  // Checks that a round's time limit starts when it is sent to a booted worker: waiting longer than the limit for the new worker to boot is no timeout.
  test('a timeout during the wait is not charged', async () => {
    const r = await startRunner({ timeoutMs: 30, graceMs: 5000 }, ['ready', 'held'])
    const first = r.run('spider-range', 'print(1)')
    const second = r.run('spider-range', 'print(2)')
    await settle()
    answerLatest()
    await expect(first).resolves.toEqual(PASSED)
    let settled = false
    second.then(
      () => (settled = true),
      () => (settled = true),
    )
    await settle(150)
    expect(settled).toBe(false)
    workers[1].finishBoot()
    await settle()
    answerLatest()
    await expect(second).resolves.toEqual(PASSED)
  })

  // Checks that a worker that fails to boot when its turn comes is replaced by the next one, and the round waiting for it still runs.
  test('a worker that fails to boot is replaced and the queued round still runs', async () => {
    const r = await startRunner({}, ['ready', 'held'])
    const first = r.run('spider-range', 'print(1)')
    const second = r.run('spider-range', 'print(2)')
    await settle()
    answerLatest()
    await expect(first).resolves.toEqual(PASSED)
    await settle()
    workers[1].send({ type: 'bootFailed', message: 'download dropped' })
    await settle()
    expect(workers[1].terminated).toBe(true)
    expect(workers[1].runs).toEqual([])
    expect(workers[2].runs.map((run) => run.code)).toEqual(['print(2)'])
    answerLatest()
    await expect(second).resolves.toEqual(PASSED)
  })

  // Checks that when the worker that takes over fails to boot as well (two failed boots in a row) the waiting round is refused with the start error, instead of the runner making workers forever.
  test('two failed boots in a row refuse the waiting round', async () => {
    const r = await startRunner({}, ['ready', 'held', 'held', 'held'])
    const first = r.run('spider-range', 'print(1)')
    const second = r.run('spider-range', 'print(2)')
    await settle()
    answerLatest()
    await expect(first).resolves.toEqual(PASSED)
    await settle()
    workers[1].send({ type: 'bootFailed', message: 'download dropped' })
    await settle()
    expect(workers).toHaveLength(4)
    workers[2].send({ type: 'bootFailed', message: 'download dropped again' })
    await expect(second).rejects.toThrow('The Python sandbox could not start: download dropped again')
    expect(workers).toHaveLength(4)
    expect(workers.flatMap((worker) => worker.runs)).toHaveLength(1)
  })

  // Checks that the runner says when a round is waiting for a worker to boot, and stops saying so once the round is sent.
  test('onWaiting says when a round waits for a worker to boot', async () => {
    const r = await startRunner({}, ['ready', 'held'])
    const heard: boolean[] = []
    r.onWaiting?.((waiting) => heard.push(waiting))
    const first = r.run('spider-range', 'print(1)')
    const second = r.run('spider-range', 'print(2)')
    await settle()
    expect(heard).toEqual([])
    answerLatest()
    await expect(first).resolves.toEqual(PASSED)
    expect(heard).toEqual([true])
    workers[1].finishBoot()
    await settle()
    expect(heard).toEqual([true, false])
    answerLatest()
    await expect(second).resolves.toEqual(PASSED)
    expect(heard).toEqual([true, false])
  })

  // Checks that a warm spare that fails after it booted is replaced when its turn comes, so the next round waits for a new worker's boot instead of being sent to a dead one and charged a timeout.
  test('a warm spare that fails after its boot is never sent a round', async () => {
    const r = await startRunner({ timeoutMs: 30, graceMs: 5000 })
    workers[1].crash('gone')
    const first = r.run('spider-range', 'print(1)')
    await settle()
    answerLatest()
    await expect(first).resolves.toEqual(PASSED)
    const second = r.run('spider-range', 'print(2)')
    await settle()
    expect(workers[1].runs).toEqual([])
    expect(workers[1].terminated).toBe(true)
    expect(workers[2].runs.map((run) => run.code)).toEqual(['print(2)'])
    answerOn(workers[2])
    await expect(second).resolves.toEqual(PASSED)
  })

  // Checks the test-only setting the reset tests use: with reuseWorker one worker runs every round, so the reset inside it can be tested alone.
  test('reuseWorker keeps one worker for every round', async () => {
    const r = await startRunner({ reuseWorker: true })
    for (const code of ['print(1)', 'print(2)']) {
      const round = r.run('spider-range', code)
      await settle()
      answerLatest()
      await expect(round).resolves.toEqual(PASSED)
    }
    expect(workers[0].runs.map((run) => run.code)).toEqual(['print(1)', 'print(2)'])
    expect(workers).toHaveLength(2)
  })
})
