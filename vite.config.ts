/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.9
 * Intent: Vite build and server settings for the Debug Dungeon web app.
 * Decision: Both dev and preview servers send COOP and COEP so the page is cross-origin isolated, set by a middleware ahead of the file server so a 304 Not Modified keeps them; preview also sends the site's Content Security Policy so end-to-end tests run under what ships, only a test-mode build adds the runner, arena, fight, typed, map and between rooms test pages, the build writes a manifest so scripts/check-entry.ts can prove the first screen stays light, the worker is told the Pyodide version so it loads from that version's folder, and every build carries its own version and writes it to version.json so an open page can tell when a newer one is online.
 */
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

/** The site's Content Security Policy, the same string public/_headers ships (a unit test keeps the two equal). */
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:"

/** The installed Pyodide version; Pyodide is served from public/pyodide/<version>/ so it can be cached for a year. */
export const PYODIDE_VERSION = (
  JSON.parse(readFileSync(new URL('./node_modules/pyodide/package.json', import.meta.url), 'utf8')) as { version: string }
).version

/** Returns the build version: the package version plus the first seven characters of the commit, or "dev" for a local build. */
export function buildVersion(packageVersion: string, sha: string | undefined): string {
  return `${packageVersion}+${sha ? sha.slice(0, 7) : 'dev'}`
}

/** This build's version; CI sets GITHUB_SHA. */
export const BUILD_VERSION = buildVersion(
  (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version,
  process.env.GITHUB_SHA,
)

// Writes version.json next to index.html so an open page can ask which version is online.
function versionFile(): Plugin {
  return {
    name: 'version-file',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify({ version: BUILD_VERSION })}\n` })
    },
  }
}

// Cross-origin isolation headers, shared by the dev and preview servers.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

// The headers the preview server sends: isolation plus the site's Content Security Policy.
const previewHeaders = { ...isolationHeaders, 'Content-Security-Policy': CONTENT_SECURITY_POLICY }

// Sets the given headers on every response, ahead of the static file server, so a 304 Not Modified keeps them too (Safari checks COEP on a worker's repeat load).
function headersOnEveryResponse(dev: Record<string, string>, preview: Record<string, string>): Plugin {
  // Returns a middleware that writes each header before the next handler runs.
  const setAll = (headers: Record<string, string>) => (_req: unknown, res: { setHeader(name: string, value: string): void }, next: () => void) => {
    for (const [name, value] of Object.entries(headers)) res.setHeader(name, value)
    next()
  }
  return {
    name: 'headers-on-every-response',
    configureServer(server) {
      server.middlewares.use(setAll(dev))
    },
    configurePreviewServer(server) {
      server.middlewares.use(setAll(preview))
    },
  }
}

// Resolves a path in this project to an absolute file path for the build inputs.
const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// Lists the pages to build: the game, plus the runner, arena, fight, typed, map and between rooms test pages in test mode only.
function pages(mode: string): Record<string, string> {
  const inputs: Record<string, string> = { main: fromRoot('./index.html') }
  if (mode === 'test') {
    inputs.runner = fromRoot('./tests/e2e/runner.html')
    inputs.arena = fromRoot('./tests/e2e/arena.html')
    inputs.fight = fromRoot('./tests/e2e/fight.html')
    inputs.typed = fromRoot('./tests/e2e/typed.html')
    inputs.map = fromRoot('./tests/e2e/map.html')
    inputs.between = fromRoot('./tests/e2e/between.html')
  }
  return inputs
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), versionFile(), headersOnEveryResponse(isolationHeaders, previewHeaders)],
  define: { __PYODIDE_VERSION__: JSON.stringify(PYODIDE_VERSION), __BUILD_VERSION__: JSON.stringify(BUILD_VERSION) },
  server: { headers: isolationHeaders },
  preview: { headers: previewHeaders },
  worker: { format: 'es' },
  build: {
    manifest: true,
    rolldownOptions: { input: pages(mode) },
  },
}))
