/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Catches a lazy part of the game that failed to load, shows a stand-in in its place, and reports the failure once; a part that broke for any other reason gets a stand-in of its own and is written to the console.
 * Decision: React hands a rejected lazy import to the nearest error boundary, so without one the whole screen would go blank; this boundary keeps the screen and lets the app ask whether a newer version is online. It reports each failure once, so a re-render never asks again. Version 1.1 (stage 5): every screen past the title now sits inside this boundary, so it also catches a screen whose own code breaks. That is not a failed download: Try again would only break again and a newer version is no answer, so it gets the crashed stand-in instead, never asks for the update check, and the error goes to console.error once so it is never swallowed. The game's loaders mark a failed import with LoadFailure (through loadFailed), which is how the boundary tells the two apart; the failed-import messages Chrome, Firefox and Safari use, and Vite's failed CSS preload, count too, as a backstop for an import that was not marked.
 */
import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

/** A lazy part of the game that failed to download; the import's own error is kept as the cause. */
export class LoadFailure extends Error {
  // Wraps the import's error.
  constructor(cause: unknown) {
    super('A part of the game failed to load.', { cause })
    this.name = 'LoadFailure'
  }
}

// Throws the import's error again, marked as a failed load; give it to an import's catch.
export function loadFailed(error: unknown): never {
  throw new LoadFailure(error)
}

/** The messages browsers and Vite give a failed import or preload, for an import that was not marked. */
const FAILED_IMPORT = /dynamically imported module|Importing a module script failed|Unable to preload CSS/i

// Says whether an error is a part of the game that failed to load, rather than code that broke.
export function isLoadFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return error.name === 'LoadFailure' || FAILED_IMPORT.test(error.message)
}

/** What the boundary is given: the part, its stand-ins for a failed load and for a crash, and who to tell about a failed load. */
interface LoadBoundaryProps {
  fallback: ReactNode
  crashed: ReactNode
  onError: () => void
  children: ReactNode
}

/** Whether the part is showing, failed to load, or broke. */
interface LoadBoundaryState {
  failed: 'load' | 'crash' | null
}

/** Shows the right stand-in once the part has failed to load or broken. */
export class LoadBoundary extends Component<LoadBoundaryProps, LoadBoundaryState> {
  state: LoadBoundaryState = { failed: null }

  // Switches to the load stand-in for a failed load and to the crashed stand-in for anything else.
  static getDerivedStateFromError(error: unknown): LoadBoundaryState {
    return { failed: isLoadFailure(error) ? 'load' : 'crash' }
  }

  // Reports a failed load once, and writes any other error to the console once.
  componentDidCatch(error: unknown, _info: ErrorInfo): void {
    if (isLoadFailure(error)) this.props.onError()
    else console.error('A part of the game broke while it was showing:', error)
  }

  // Renders the part, or its stand-in after a failure.
  render(): ReactNode {
    if (this.state.failed === 'load') return this.props.fallback
    if (this.state.failed === 'crash') return this.props.crashed
    return this.props.children
  }
}
