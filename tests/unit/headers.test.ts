/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.2
 * Intent: Checks public/_headers: the Content Security Policy matches the preview server's, the cache rules are right, and the file stays inside Cloudflare's limits.
 * Decision: The policy is written once in vite.config.ts and once in _headers (which cannot import code), so this test is what stops the two drifting apart; hashed and versioned files are cached for a year and the page and version file are checked on every visit, so a new version shows up straight away. The game page also says no-transform, so Cloudflare cannot add its analytics script to it on the way out.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { CONTENT_SECURITY_POLICY } from '../../vite.config.ts'

// Checks that _headers carries exactly the policy vite.config.ts gives the preview server.
test('preview CSP matches public/_headers', () => {
  const headers = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8')
  const line = headers.split('\n').find((l) => l.trim().startsWith('Content-Security-Policy:'))
  expect(line?.trim()).toBe(`Content-Security-Policy: ${CONTENT_SECURITY_POLICY}`)
})

/** One rule in _headers: a path pattern and its header lines. */
interface Rule {
  path: string
  headers: string[]
}

// Splits _headers into rules: an unindented line starts a rule, indented lines are its headers.
function rules(): Rule[] {
  const text = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8')
  const out: Rule[] = []
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue
    if (/^\s/.test(line)) out[out.length - 1]?.headers.push(line.trim())
    else out.push({ path: line.trim(), headers: [] })
  }
  return out
}

// Returns the header lines of the rule for one path pattern.
function headersFor(path: string): string[] {
  return rules().find((rule) => rule.path === path)?.headers ?? []
}

/** The cache header for files whose address changes when their content does. */
const IMMUTABLE = 'Cache-Control: public, max-age=31536000, immutable'

// Checks _headers stays inside Cloudflare's limits of 100 rules and 2,000 characters a line.
test('_headers fits Cloudflare limits', () => {
  const text = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8')
  expect(rules().length).toBeLessThanOrEqual(100)
  for (const line of text.split('\n')) expect(line.length).toBeLessThanOrEqual(2000)
})

// Checks every response still gets the isolation headers the Python interrupt needs.
test('every path keeps COOP and COEP', () => {
  expect(headersFor('/*')).toEqual(
    expect.arrayContaining(['Cross-Origin-Opener-Policy: same-origin', 'Cross-Origin-Embedder-Policy: require-corp']),
  )
})

// Checks hashed build files and the versioned Pyodide folder are cached for a year.
test('hashed assets and Pyodide are cached for a year', () => {
  expect(headersFor('/assets/*')).toContain(IMMUTABLE)
  expect(headersFor('/pyodide/*')).toContain(IMMUTABLE)
})

// Checks the page and the version file are checked with the server on every visit.
test('the page and version file are never served stale', () => {
  for (const path of ['/', '/index.html']) expect(headersFor(path)).toContain('Cache-Control: no-cache, no-transform')
  expect(headersFor('/version.json')).toContain('Cache-Control: no-cache')
})

// Checks the game page tells Cloudflare not to change it, which keeps its analytics script out of the page.
test('the game page may not be changed on the way to the player', () => {
  for (const path of ['/', '/index.html']) expect(headersFor(path).join('\n')).toMatch(/Cache-Control: .*no-transform/)
})
