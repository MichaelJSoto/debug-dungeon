/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Asks the site whether a newer version of the game is online when a part of this page fails to load, and shares the answer with every screen.
 * Decision: A lazy part (the Phaser arena, CodeMirror, the Python runner) failing is the one sign that a deploy may have replaced the files this page expects, so only a failure starts a check; a page that loads fine never asks. Checks are kept to one a minute, and a newer answer is final for this page, because only a reload can fix it. The timing lives in a plain class so it can be tested without React.
 */
import { createContext, createElement, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { checkForUpdate } from './version.ts'
import type { Fetcher, UpdateStatus } from './version.ts'

/** Where the check stands: not asked yet, or the site's last answer. */
export type CheckStatus = 'idle' | UpdateStatus

/** What a screen can read and do. */
export interface UpdateCheck {
  status: CheckStatus
  check(): void
}

/** The shortest gap between two questions to the site. */
export const CHECK_GAP_MS = 60_000

/** Holds the status and asks the site at most once a minute. */
export class UpdateChecker {
  status: CheckStatus = 'idle'
  private last = -Infinity
  private listeners = new Set<(status: CheckStatus) => void>()
  private readonly fetcher: Fetcher
  private readonly current: string
  private readonly now: () => number

  // Keeps the fetcher, this page's version and the clock (tests pass a fake one).
  constructor(fetcher: Fetcher, current: string, now: () => number = () => Date.now()) {
    this.fetcher = fetcher
    this.current = current
    this.now = now
  }

  // Adds a listener and returns the function that removes it.
  listen(fn: (status: CheckStatus) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  // Asks the site unless it was asked in the last minute or a newer version is already known.
  async check(): Promise<void> {
    if (this.status === 'newer') return
    const at = this.now()
    if (at - this.last < CHECK_GAP_MS) return
    this.last = at
    const next = await checkForUpdate(this.fetcher, this.current)
    if (next === this.status) return
    this.status = next
    for (const fn of this.listeners) fn(next)
  }
}

const UpdateContext = createContext<UpdateCheck>({ status: 'idle', check: () => undefined })

// Gives a screen the update status and the check to call when a part fails to load.
export function useUpdateCheck(): UpdateCheck {
  return useContext(UpdateContext)
}

// Holds one checker for the page and shares its status with the screens.
export function UpdateProvider({ fetcher, current, children }: { fetcher: Fetcher; current: string; children: ReactNode }) {
  const checker = useMemo(() => new UpdateChecker(fetcher, current), [fetcher, current])
  const [status, setStatus] = useState<CheckStatus>(checker.status)

  // Follows the checker's answers while the app is on screen.
  useEffect(() => checker.listen(setStatus), [checker])

  const value = useMemo<UpdateCheck>(() => ({ status, check: () => void checker.check() }), [status, checker])
  return createElement(UpdateContext.Provider, { value }, children)
}
