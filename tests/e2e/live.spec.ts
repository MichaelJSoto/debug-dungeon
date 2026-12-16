/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.3
 * Intent: Checks the live site right after a deploy: the security headers and isolation the Python worker needs, the deployed version, how Pyodide and missing files are served, and that the first day reaches the first fight.
 * Decision: Runs only in the live project, which the smoke job turns on with LIVE_URL. It first waits up to 60 seconds for /version.json to name this commit, since a new version takes a moment to reach every Cloudflare location, so every later check sees the build that was just deployed. The expected version is read from package.json and GITHUB_SHA, the same way the build stamps it. A repeat request answered 304 must keep COOP and COEP, since Safari checks them when it loads the same worker again. The page must also arrive without Cloudflare's analytics script, which the game's policy would block; that request asks for HTML the way a browser does, since Cloudflare only adds the script to requests that accept text/html.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { press, problems } from './support/play.ts'

/** The site's Content Security Policy, word for word as public/_headers sends it. */
const CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:"

// Reads the version field of a package.json file in the repo.
function versionOf(path: string): string {
  return (JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')) as { version: string }).version
}

/** The version the deploy just published: the package version plus the first seven characters of the commit. */
const EXPECTED = `${versionOf('package.json')}+${(process.env.GITHUB_SHA ?? 'dev').slice(0, 7)}`
/** The Pyodide version the site serves its runtime under. */
const PYODIDE = versionOf('node_modules/pyodide/package.json')

// Waits until the live site answers with this commit's version before any check runs.
test.beforeAll(async ({ playwright, baseURL }) => {
  const api = await playwright.request.newContext({ baseURL })
  await expect
    .poll(
      async () => {
        const response = await api.get('/version.json', { headers: { 'cache-control': 'no-cache' } }).catch(() => null)
        if (!response?.ok()) return null
        return ((await response.json()) as { version?: string }).version ?? null
      },
      { timeout: 60_000, intervals: [2_000] },
    )
    .toBe(EXPECTED)
  await api.dispose()
})

// Checks the home page answers with every security header the game needs.
test('the home page sends COOP, COEP and the exact Content Security Policy', async ({ request }) => {
  const response = await request.get('/')
  expect(response.status()).toBe(200)
  const headers = response.headers()
  expect(headers['cross-origin-opener-policy']).toBe('same-origin')
  expect(headers['cross-origin-embedder-policy']).toBe('require-corp')
  expect(headers['content-security-policy']).toBe(CSP)
})

/** The Accept header Chrome sends for a page load; Cloudflare adds its analytics script only to requests that accept text/html. */
const PAGE_ACCEPT = 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8'

// Checks Cloudflare left the page as built: no-transform is sent and no analytics script was added to a browser-style page request.
test('the home page arrives without an added analytics script', async ({ request }) => {
  const response = await request.get('/', { headers: { accept: PAGE_ACCEPT } })
  expect(response.headers()['cache-control']).toContain('no-transform')
  expect(await response.text()).not.toContain('cloudflareinsights')
})

// Checks the page is cross-origin isolated, which the Python interrupt depends on.
test('the page is cross-origin isolated', async ({ page }) => {
  await page.goto('/')
  expect(await page.evaluate(() => window.crossOriginIsolated)).toBe(true)
})

// Checks the live version names this commit.
test('version.json names this deploy', async ({ request }) => {
  const response = await request.get('/version.json')
  expect(((await response.json()) as { version: string }).version).toBe(EXPECTED)
})

// Checks the Python runtime is served as WebAssembly with a year-long cache.
test('Pyodide is served as WebAssembly with the immutable cache header', async ({ request }) => {
  const response = await request.get(`/pyodide/${PYODIDE}/pyodide.asm.wasm`)
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('application/wasm')
  expect(response.headers()['cache-control']).toBe('public, max-age=31536000, immutable')
})

// Checks a repeat request answered with 304 Not Modified still sends COOP and COEP, which Safari needs when it loads a worker again.
test('a not modified answer keeps the isolation headers', async ({ request }) => {
  const first = await request.get('/favicon.svg')
  const etag = first.headers()['etag']
  test.skip(!etag, 'Cloudflare sent no ETag, so there is no repeat answer to check')
  const again = await request.get('/favicon.svg', { headers: { 'if-none-match': etag } })
  if (again.status() === 304) {
    expect(again.headers()['cross-origin-embedder-policy']).toBe('require-corp')
    expect(again.headers()['cross-origin-opener-policy']).toBe('same-origin')
  } else {
    expect(again.status()).toBe(200)
  }
})

// Checks the test pages and the build manifest never ship.
test('test pages and the build manifest are not online', async ({ request }) => {
  expect((await request.get('/runner.html')).status()).toBe(404)
  expect((await request.get('/.vite/manifest.json')).status()).toBe(404)
})

// Checks an unknown address answers 404 with the game's own 404 page.
test('an unknown address shows the 404 page', async ({ request }) => {
  const response = await request.get('/no-such-room')
  expect(response.status()).toBe(404)
  expect(await response.text()).toContain('Back to Debug Dungeon')
})

// Starts the first day on the live site and reaches the first fight with no console problems.
test('the first day reaches the first fight', async ({ page }) => {
  const found = problems(page)
  await page.goto('/')
  await press(page, page.getByRole('button', { name: 'Start your first day' }))
  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await press(page, page.locator('.room[data-state="next"]'))
  await expect(page.locator('.arena canvas')).toHaveCount(1, { timeout: 30_000 })
  expect(found).toEqual([])
})
