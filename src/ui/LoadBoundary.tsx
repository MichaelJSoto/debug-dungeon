/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Catches a lazy part of the game that failed to load, shows a stand-in in its place, and reports the failure once.
 * Decision: React hands a rejected lazy import to the nearest error boundary, so without one the whole screen would go blank; this boundary keeps the screen and lets the app ask whether a newer version is online. It reports each failure once, so a re-render never asks again.
 */
import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

/** What the boundary is given: the part, its stand-in and who to tell. */
interface LoadBoundaryProps {
  fallback: ReactNode
  onError: () => void
  children: ReactNode
}

/** Shows the stand-in once the part has failed. */
export class LoadBoundary extends Component<LoadBoundaryProps, { failed: boolean }> {
  state = { failed: false }

  // Switches to the stand-in when the part throws.
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  // Reports the failure once.
  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    this.props.onError()
  }

  // Renders the part, or its stand-in after a failure.
  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
