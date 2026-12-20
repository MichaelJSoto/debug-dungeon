/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.2
 * Intent: The game's way to run a player's Python: one sandboxed worker runs rounds one at a time with a time limit, and a warm spare stands by to replace it.
 * Decision: A round that runs past timeoutMs is answered as a timeout at once and the worker is interrupted, with the interrupt written again every INTERRUPT_REPEAT_MS because Pyodide reads and then clears the flag in two steps and can wipe a write that lands between them; only if it stays silent for graceMs more is it terminated and the spare promoted, so a stuck loop costs one round, never the run. The worker factory is an option so Node tests can supply worker threads. Every reply is checked before it is used: a worker that already booted cannot boot or fail its boot again, and a reply whose shape or id matches no pending round is dropped, so a forged message cannot end the session. A worker whose per-round reset fails is replaced and the round runs again on the spare (once), so a reset failure never costs the player a round. Version 1.2 (stage 5): the runner sits in the first screen's download, so it no longer imports the challenges; it loads them as their own part when it is made, ready waits for them as well as the worker's boot (a failed load reads as a runner that failed to load, so Try again asks again), and each round looks its challenge up through that one shared load, which keeps rounds in the order they were asked for.
 */
import type { Challenge } from '../challenges/types.ts'
import { loadChallenge, loadChallenges } from '../challenges/words.ts'
import { TIMEOUT_MESSAGE } from './messages.ts'
import type { WorkerReply, WorkerRequest } from './sandboxCore.ts'
import type { RoundResult } from './types.ts'

/** The sandbox worker as the runner sees it: a browser Worker in the game, a worker thread in Node tests. Its messages are untrusted until checked. */
export interface RunnerWorker {
  postMessage(message: WorkerRequest): void
  terminate(): void
  listen(onMessage: (reply: unknown) => void, onError: (reason: string) => void): void
}

/** Settings for createPythonRunner; every one is optional. */
export interface PythonRunnerOptions {
  /** How long a round may run before it is interrupted. Default 3000 ms. */
  timeoutMs?: number
  /** How long an interrupted worker has to answer before it is terminated. Default 1000 ms. */
  graceMs?: number
  /** Makes a new sandbox worker. Default: the Vite-bundled worker.ts as a module worker. */
  createWorker?: () => RunnerWorker
}

/** Runs typed rounds in the sandbox. */
export interface PythonRunner {
  ready: Promise<void>
  run(challengeId: string, code: string): Promise<RoundResult>
  dispose(): void
}

/** One worker and its state: its interrupt flag and whether it has booted. */
interface Slot {
  worker: RunnerWorker
  interrupt: Int32Array
  ready: Promise<void>
  booted: boolean
  failure: Error | null
}

/** A round waiting for its turn, and how many workers have already failed to reset for it. */
interface Job {
  challenge: Challenge
  code: string
  resetFailures: number
  resolve(result: RoundResult): void
  reject(error: Error): void
}

/** The round the active worker is running now. */
interface Current {
  id: number
  job: Job
  slot: Slot
  timedOut: boolean
  timer: ReturnType<typeof setTimeout>
  grace: ReturnType<typeof setTimeout> | null
  repeat: ReturnType<typeof setInterval> | null
}

/** How often an unanswered interrupt is written again: Pyodide reads the flag and then clears it, so a write between the two is lost. */
const INTERRUPT_REPEAT_MS = 50

/** The statuses a round result may carry. */
const STATUSES: ReadonlySet<unknown> = new Set(['passed', 'failed', 'error', 'timeout', 'blocked'])

// Says whether a value is a plain object, so its fields can be read without throwing.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

// Says whether a behavior row is an object whose why line, if it has one, is text the screen can show.
function isBehaviorRow(value: unknown): boolean {
  return isRecord(value) && (value.why === undefined || typeof value.why === 'string')
}

// Says whether a value has the RoundResult shape: a known status, test and behavior lists of objects (a behavior why line only as text), text stdout and an optional error object.
function isRoundResult(value: unknown): value is RoundResult {
  if (!isRecord(value) || !STATUSES.has(value.status) || typeof value.stdout !== 'string') return false
  if (!Array.isArray(value.tests) || !value.tests.every(isRecord)) return false
  if (!Array.isArray(value.behavior) || !value.behavior.every(isBehaviorRow)) return false
  return value.error === undefined || isRecord(value.error)
}

// Says whether a message has the shape of one of the replies a sandbox worker sends.
function isWorkerReply(value: unknown): value is WorkerReply {
  if (!isRecord(value)) return false
  switch (value.type) {
    case 'ready':
      return true
    case 'bootFailed':
      return typeof value.message === 'string'
    case 'result':
      return Number.isInteger(value.id) && isRoundResult(value.result)
    case 'interrupted':
      return Number.isInteger(value.id)
    case 'crashed':
    case 'resetFailed':
      return Number.isInteger(value.id) && typeof value.message === 'string'
    default:
      return false
  }
}

// Builds the result for a round stopped by the time limit, with the friendly loop line as its plain words.
function timeoutResult(): RoundResult {
  return {
    status: 'timeout',
    tests: [],
    behavior: [],
    error: { name: 'Timeout', line: null, message: TIMEOUT_MESSAGE, plain: TIMEOUT_MESSAGE },
    stdout: '',
  }
}

// Starts the browser's sandbox worker as a module worker and adapts it to RunnerWorker.
function browserWorker(): RunnerWorker {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  return {
    postMessage: (message) => worker.postMessage(message),
    terminate: () => worker.terminate(),
    listen(onMessage, onError) {
      worker.onmessage = (event: MessageEvent<unknown>) => onMessage(event.data)
      worker.onerror = (event: ErrorEvent) => {
        event.preventDefault()
        onError(event.message)
      }
    },
  }
}

// Creates a runner with one active worker and one warm spare; rounds run one at a time in the order they were asked for.
export function createPythonRunner(opts: PythonRunnerOptions = {}): PythonRunner {
  const timeoutMs = opts.timeoutMs ?? 3000
  const graceMs = opts.graceMs ?? 1000
  const createWorker = opts.createWorker ?? browserWorker
  const queue: Job[] = []
  let current: Current | null = null
  let nextId = 1
  let disposed = false

  // Starts a worker, hands it its interrupt flag and tracks its boot.
  function makeSlot(): Slot {
    const buffer = new SharedArrayBuffer(4)
    const worker = createWorker()
    let settle: { resolve(): void; reject(error: Error): void } = { resolve: () => {}, reject: () => {} }
    const ready = new Promise<void>((resolve, reject) => {
      settle = { resolve, reject }
    })
    ready.catch(() => {})
    const slot: Slot = { worker, interrupt: new Int32Array(buffer), ready, booted: false, failure: null }
    worker.listen(
      (reply) => onReply(slot, reply, settle),
      (reason) => onWorkerError(slot, reason, settle),
    )
    worker.postMessage({ type: 'boot', interrupt: buffer })
    return slot
  }

  let active = makeSlot()
  let spare = makeSlot()

  /** Ready once the first worker has booted and the challenges have loaded. */
  const ready = Promise.all([active.ready, loadChallenges()]).then(() => undefined)
  ready.catch(() => {})

  // Rejects every queued round with the given error.
  function failQueue(error: Error): void {
    for (const job of queue.splice(0)) job.reject(error)
  }

  // Sends the next queued round to the active worker when it is booted and free.
  function pump(): void {
    if (disposed || current || queue.length === 0) return
    if (active.failure) return failQueue(active.failure)
    if (!active.booted) return
    const job = queue.shift() as Job
    const id = nextId++
    const slot = active
    current = { id, job, slot, timedOut: false, timer: setTimeout(() => onTimeout(id), timeoutMs), grace: null, repeat: null }
    slot.worker.postMessage({ type: 'run', id, challenge: job.challenge, code: job.code })
  }

  // Answers a round that ran too long as a timeout, interrupts it (again and again until it answers, so a lost write cannot strand it), and gives the worker graceMs to answer.
  function onTimeout(id: number): void {
    if (!current || current.id !== id) return
    const interrupt = current.slot.interrupt
    Atomics.store(interrupt, 0, 2)
    current.repeat = setInterval(() => Atomics.store(interrupt, 0, 2), INTERRUPT_REPEAT_MS)
    current.timedOut = true
    current.job.resolve(timeoutResult())
    current.grace = setTimeout(() => onGraceOver(id), graceMs)
  }

  // Terminates a worker that never answered its interrupt and moves on with the spare.
  function onGraceOver(id: number): void {
    if (!current || current.id !== id) return
    finishCurrent()
    replaceActive()
    pump()
  }

  // Terminates the active worker, promotes the warm spare and starts a new spare.
  function replaceActive(): void {
    active.worker.terminate()
    active = spare
    spare = makeSlot()
  }

  // Ends the current round: clears its timers (and stops writing the interrupt) and frees the worker.
  function finishCurrent(): Current | null {
    const done = current
    if (done) {
      clearTimeout(done.timer)
      if (done.grace) clearTimeout(done.grace)
      if (done.repeat) clearInterval(done.repeat)
    }
    current = null
    return done
  }

  // Handles a worker's reply; a malformed reply, a second boot answer, or a reply from a replaced worker or for a round already finished is ignored.
  function onReply(slot: Slot, reply: unknown, settle: { resolve(): void; reject(error: Error): void }): void {
    if (disposed || !isWorkerReply(reply)) return
    if (reply.type === 'ready' || reply.type === 'bootFailed') {
      if (slot.booted || slot.failure) return
    }
    if (reply.type === 'ready') {
      slot.booted = true
      settle.resolve()
      return pump()
    }
    if (reply.type === 'bootFailed') {
      slot.failure = new Error(`The Python sandbox could not start: ${reply.message}`)
      settle.reject(slot.failure)
      return pump()
    }
    if (!current || current.slot !== slot || current.id !== reply.id) return
    const done = finishCurrent() as Current
    if (reply.type === 'result' && !done.timedOut) done.job.resolve(reply.result)
    if (reply.type === 'interrupted' && !done.timedOut) done.job.resolve(timeoutResult())
    if (reply.type === 'crashed') {
      if (!done.timedOut) done.job.reject(new Error(`The Python sandbox failed: ${reply.message}`))
      replaceActive()
    }
    if (reply.type === 'resetFailed') retryOnSpare(done.job, reply.message, done.timedOut)
    pump()
  }

  // Replaces a worker whose reset failed before the round's code ran, and puts the round first in line for the promoted spare; a round whose reset fails a second time is rejected, and one already answered as a timeout is not run again.
  function retryOnSpare(job: Job, message: string, answered: boolean): void {
    replaceActive()
    if (answered) return
    job.resetFailures += 1
    if (job.resetFailures > 1) job.reject(new Error(`The Python sandbox failed: ${message}`))
    else queue.unshift(job)
  }

  // Handles a worker that failed outright: a booting worker fails its boot, and the active one is replaced.
  function onWorkerError(slot: Slot, reason: string, settle: { resolve(): void; reject(error: Error): void }): void {
    if (disposed) return
    if (!slot.booted) {
      slot.failure = new Error(`The Python sandbox could not start: ${reason}`)
      settle.reject(slot.failure)
    }
    if (slot !== active) return
    if (current && current.slot === slot) {
      const done = finishCurrent() as Current
      if (!done.timedOut) done.job.reject(new Error(`The Python sandbox failed: ${reason}`))
    }
    if (slot.booted) replaceActive()
    pump()
  }

  return {
    ready,
    // Queues one round once its challenge is looked up; an unknown challenge and a disposed runner (before or during the lookup) are refused.
    run(challengeId, code) {
      if (disposed) return Promise.reject(new Error('The Python runner has been disposed.'))
      return loadChallenge(challengeId).then(
        (challenge) =>
          new Promise<RoundResult>((resolve, reject) => {
            if (disposed) return reject(new Error('The Python runner has been disposed.'))
            queue.push({ challenge, code, resetFailures: 0, resolve, reject })
            pump()
          }),
      )
    },
    // Terminates both workers and rejects the round in flight and every queued round.
    dispose() {
      if (disposed) return
      disposed = true
      const error = new Error('The Python runner has been disposed.')
      const done = finishCurrent()
      if (done && !done.timedOut) done.job.reject(error)
      failQueue(error)
      active.worker.terminate()
      spare.worker.terminate()
    },
  }
}
