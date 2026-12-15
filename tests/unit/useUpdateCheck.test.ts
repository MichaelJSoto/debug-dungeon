/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the update check's timing: it asks the site at most once a minute, and once it knows a newer version is out it stops asking.
 * Decision: The check is a small class the React hook wraps, so its timing is tested with a fake clock and a fake fetcher, without rendering anything.
 */
import { expect, test } from 'vitest'
import { UpdateChecker } from '../../src/app/useUpdateCheck.ts'
import type { Fetcher } from '../../src/app/version.ts'

// Makes a fetcher that answers with the given version and counts its calls.
function answering(version: string): { fetcher: Fetcher; calls: () => number } {
  let calls = 0
  // Answers one version request.
  const fetcher: Fetcher = async () => {
    calls += 1
    return new Response(JSON.stringify({ version }), { status: 200 })
  }
  return { fetcher, calls: () => calls }
}

// Checks two checks within a minute ask the site once.
test('checks within a minute ask the site once', async () => {
  let now = 0
  const site = answering('1.0.0+a')
  const checker = new UpdateChecker(site.fetcher, '1.0.0+a', () => now)
  await checker.check()
  now = 59_000
  await checker.check()
  expect(site.calls()).toBe(1)
  expect(checker.status).toBe('current')
})

// Checks a check a minute later asks again.
test('a check a minute later asks again', async () => {
  let now = 0
  const site = answering('1.0.0+a')
  const checker = new UpdateChecker(site.fetcher, '1.0.0+a', () => now)
  await checker.check()
  now = 60_000
  await checker.check()
  expect(site.calls()).toBe(2)
})

// Checks a newer version stays newer and is not asked about again.
test('once a newer version is known it is not asked again', async () => {
  let now = 0
  const site = answering('2.0.0+b')
  const checker = new UpdateChecker(site.fetcher, '1.0.0+a', () => now)
  await checker.check()
  now = 120_000
  await checker.check()
  expect(checker.status).toBe('newer')
  expect(site.calls()).toBe(1)
})

// Checks the status starts idle and listeners hear each change.
test('the status starts idle and listeners hear the change', async () => {
  const seen: string[] = []
  const checker = new UpdateChecker(answering('2.0.0+b').fetcher, '1.0.0+a', () => 0)
  expect(checker.status).toBe('idle')
  checker.listen((s) => seen.push(s))
  await checker.check()
  expect(seen).toEqual(['newer'])
})
