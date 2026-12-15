/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the Cloudflare settings that put the built site online at dungeon.michaeljsoto.com.
 * Decision: The site is static assets only (no Worker script), so the _headers file applies to every response; a wrong name, folder or address here would publish the wrong thing or nothing, so the values are pinned.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

/** The settings in wrangler.jsonc, with its line comments removed. */
interface WranglerConfig {
  name?: string
  main?: string
  compatibility_date?: string
  workers_dev?: boolean
  assets?: { directory?: string; not_found_handling?: string }
  routes?: { pattern: string; custom_domain: boolean }[]
}

// Reads wrangler.jsonc and drops its whole-line comments so JSON.parse can read it.
function readConfig(): WranglerConfig {
  const text = readFileSync(new URL('../../wrangler.jsonc', import.meta.url), 'utf8')
  const json = text
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n')
  return JSON.parse(json) as WranglerConfig
}

// Checks the Worker's name and that it serves only the built files, with the 404 page for unknown paths.
test('serves dist as static assets under the name debug-dungeon', () => {
  const config = readConfig()
  expect(config.name).toBe('debug-dungeon')
  expect(config.main).toBeUndefined()
  expect(config.assets?.directory).toBe('./dist')
  expect(config.assets?.not_found_handling).toBe('404-page')
})

// Checks the game is published only at its own address, not on a workers.dev address too.
test('publishes at dungeon.michaeljsoto.com only', () => {
  const config = readConfig()
  expect(config.routes).toEqual([{ pattern: 'dungeon.michaeljsoto.com', custom_domain: true }])
  expect(config.workers_dev).toBe(false)
})

// Checks the compatibility date is a plain calendar date, as Cloudflare requires.
test('has a compatibility date', () => {
  expect(readConfig().compatibility_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
})
