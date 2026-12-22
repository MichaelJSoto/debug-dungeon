/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.4
 * Intent: Checks the package version, the build version string and the check that tells an open page a newer version is online.
 * Decision: checkForUpdate takes the fetch function as an argument, so every answer the server can give, including none, is tested without a network. Version 1.2 (stage 5): the package is at 0.5.0, the Stage 5 release. Version 1.3 (stage 6, Task 13): the package is at 0.6.0, the Stage 6 release. Version 1.4 (stage 7): the package is at 0.7.0, the Stage 7 release.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { buildVersion } from '../../vite.config.ts'
import { checkForUpdate } from '../../src/app/version.ts'

// Checks the package is at version 0.7.0, the Stage 7 release.
test('package version reads 0.7.0', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }
  expect(pkg.version).toBe('0.7.0')
})

// Makes a fake fetch that answers with one status and body, and records what it was asked for.
function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetcher = async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  }
  return { fetcher, calls }
}

// Checks the version joins the package version with the first seven characters of the commit.
test('buildVersion uses the package version and short commit', () => {
  expect(buildVersion('0.3.0', 'abcdef1234567890')).toBe('0.3.0+abcdef1')
})

// Checks a local build without a commit says dev.
test('buildVersion says dev without a commit', () => {
  expect(buildVersion('0.3.0', undefined)).toBe('0.3.0+dev')
  expect(buildVersion('0.3.0', '')).toBe('0.3.0+dev')
})

// Checks a different version on the server counts as newer.
test('newer when the server has another version', async () => {
  const { fetcher } = fakeFetch(200, { version: '0.3.0+bbbbbbb' })
  expect(await checkForUpdate(fetcher, '0.3.0+aaaaaaa')).toBe('newer')
})

// Checks the same version counts as current.
test('current when the versions match', async () => {
  const { fetcher } = fakeFetch(200, { version: '0.3.0+aaaaaaa' })
  expect(await checkForUpdate(fetcher, '0.3.0+aaaaaaa')).toBe('current')
})

// Checks the version file is fetched past every cache.
test('asks for /version.json with no-store', async () => {
  const { fetcher, calls } = fakeFetch(200, { version: 'x' })
  await checkForUpdate(fetcher, 'x')
  expect(calls).toEqual([{ url: '/version.json', init: { cache: 'no-store' } }])
})

// Checks a failed fetch, a bad status or a bad body all count as unknown, never as newer.
test('unknown when the answer cannot be trusted', async () => {
  const offline = async () => {
    throw new TypeError('Failed to fetch')
  }
  expect(await checkForUpdate(offline, 'x')).toBe('unknown')
  expect(await checkForUpdate(fakeFetch(404, { version: 'y' }).fetcher, 'x')).toBe('unknown')
  expect(await checkForUpdate(fakeFetch(200, 'not json').fetcher, 'x')).toBe('unknown')
  expect(await checkForUpdate(fakeFetch(200, { version: 3 }).fetcher, 'x')).toBe('unknown')
  expect(await checkForUpdate(fakeFetch(200, { version: '' }).fetcher, 'x')).toBe('unknown')
})
