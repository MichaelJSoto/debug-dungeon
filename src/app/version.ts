/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Knows which version of the game this page is, and asks the site whether a newer one is online.
 * Decision: The site writes /version.json at build time and serves it with no-cache, so one small fetch answers the question; anything short of a clear answer (offline, an error, a bad file) is 'unknown', so a page is never told to reload for a version that may not exist.
 */

/** This page's version: the package version and the commit it was built from, set by vite.config.ts. */
export const BUILD_VERSION: string = __BUILD_VERSION__

/** What the site says about the version this page is running. */
export type UpdateStatus = 'newer' | 'current' | 'unknown'

/** The part of fetch the check uses, so tests can pass a fake. */
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>

/** Fetches /version.json past every cache and compares it with this page's version. */
export async function checkForUpdate(fetcher: Fetcher, current: string): Promise<UpdateStatus> {
  try {
    const response = await fetcher('/version.json', { cache: 'no-store' })
    if (response.status !== 200) return 'unknown'
    const body = (await response.json()) as { version?: unknown }
    if (typeof body?.version !== 'string' || body.version === '') return 'unknown'
    return body.version === current ? 'current' : 'newer'
  } catch {
    return 'unknown'
  }
}
