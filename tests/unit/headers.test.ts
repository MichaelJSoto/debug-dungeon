/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Checks that the Content Security Policy the preview server sends is the one the site ships in public/_headers.
 * Decision: The policy is written once in vite.config.ts and once in _headers (which cannot import code), so this test is what stops the two drifting apart.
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
