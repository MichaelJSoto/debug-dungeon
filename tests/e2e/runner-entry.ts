/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Script for the runner test page: starts a Python runner and hands Playwright a small window.dungeon API to drive it.
 * Decision: The worker's network check goes through a separate worker built from the same worker.ts, so the runner's public API stays exactly as the plan defines it.
 */
import { createPythonRunner } from '../../src/runner/pythonRunner.ts'
import type { RoundResult } from '../../src/runner/types.ts'

/** What the Playwright spec can reach on the test page. */
export interface DungeonTestApi {
  ready: Promise<void>
  run(challengeId: string, code: string): Promise<RoundResult>
  busy: number
  clicks: number
  clicksWhileBusy: number
  workerGlobals(): Promise<Record<string, string>>
}

declare global {
  interface Window {
    dungeon: DungeonTestApi
  }
}

const runner = createPythonRunner()

// Boots a fresh copy of the sandbox worker, asks it (test builds only) what its network globals are, then shuts it down.
function workerGlobals(): Promise<Record<string, string>> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../../src/runner/worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent) => {
      const reply = event.data as { type: string; globals?: Record<string, string>; message?: string }
      if (reply.type === 'ready') worker.postMessage({ type: 'probe', id: 1 })
      if (reply.type === 'probe' && reply.globals) {
        worker.terminate()
        resolve(reply.globals)
      }
      if (reply.type === 'bootFailed') {
        worker.terminate()
        reject(new Error(reply.message))
      }
    }
    worker.postMessage({ type: 'boot', interrupt: new SharedArrayBuffer(4) })
  })
}

const api: DungeonTestApi = {
  ready: runner.ready,
  busy: 0,
  clicks: 0,
  clicksWhileBusy: 0,
  // Runs one round and keeps count of rounds in flight, so a click can tell whether Python was busy.
  async run(challengeId, code) {
    api.busy += 1
    try {
      return await runner.run(challengeId, code)
    } finally {
      api.busy -= 1
    }
  },
  workerGlobals,
}

// Counts clicks on the poke button, and the ones that landed while a round was still running.
document.querySelector('#poke')?.addEventListener('click', () => {
  api.clicks += 1
  if (api.busy > 0) api.clicksWhileBusy += 1
})

window.dungeon = api
