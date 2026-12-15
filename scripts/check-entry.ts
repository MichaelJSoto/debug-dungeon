/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Build check that keeps Phaser and CodeMirror out of the first screen's download and prints the gzip size of each part.
 * Decision: Reads Vite's build manifest and follows only static imports from the game's entry, so a stray import anywhere in the first screen's chunks fails CI with the module named; Node runs this file directly by stripping its types.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

/** One chunk in Vite's build manifest. */
export interface ManifestChunk {
  file: string
  isEntry?: boolean
  isDynamicEntry?: boolean
  imports?: string[]
  dynamicImports?: string[]
}

/** Vite's build manifest, keyed by source module. */
export type Manifest = Record<string, ManifestChunk>

/** Modules too heavy for the first screen: they load when a fight or a typed round opens. */
const HEAVY = /phaser|codemirror/i

// Returns the manifest keys the entry loads before the first screen shows: the entry and its static imports, all the way down.
function entryKeys(manifest: Manifest, entry: string): string[] {
  if (!manifest[entry]) throw new Error(`${entry} is not in the build manifest`)
  const seen = new Set<string>()
  const queue = [entry]
  while (queue.length > 0) {
    const key = queue.shift() as string
    if (seen.has(key)) continue
    seen.add(key)
    queue.push(...(manifest[key]?.imports ?? []))
  }
  return [...seen]
}

/** Returns the built files the first screen downloads. */
export function entryFiles(manifest: Manifest, entry: string): string[] {
  return entryKeys(manifest, entry).map((key) => manifest[key].file)
}

/** Returns the heavy modules the first screen would download; empty means the split holds. */
export function heavyInEntry(manifest: Manifest, entry: string): string[] {
  return entryKeys(manifest, entry).filter((key) => key !== entry && HEAVY.test(key))
}

// Returns a built file's gzip size in kB, to one decimal place.
function gzipKb(dist: string, file: string): number {
  return Math.round(gzipSync(readFileSync(join(dist, file))).length / 100) / 10
}

// Reads the real build, fails on a heavy module in the entry and prints the sizes for the performance budget.
function main(): void {
  const dist = join(fileURLToPath(new URL('..', import.meta.url)), 'dist')
  const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8')) as Manifest
  const heavy = heavyInEntry(manifest, 'index.html')
  if (heavy.length > 0) {
    console.error(`The first screen loads heavy modules it should load later: ${heavy.join(', ')}`)
    process.exit(1)
  }
  const first = entryFiles(manifest, 'index.html').filter((file) => file.endsWith('.js'))
  const total = Math.round(first.reduce((sum, file) => sum + gzipKb(dist, file), 0) * 10) / 10
  console.log(`First screen JavaScript: ${total} kB gzip (${first.join(', ')})`)
  for (const [key, chunk] of Object.entries(manifest)) {
    if (chunk.isDynamicEntry && HEAVY.test(key)) console.log(`Loads later: ${chunk.file} ${gzipKb(dist, chunk.file)} kB gzip`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
