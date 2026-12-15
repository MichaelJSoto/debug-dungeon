/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Build check that keeps the site Cloudflare uploads inside the free plan's limits and free of build-only files.
 * Decision: Cloudflare refuses a deploy with a file over 25 MiB or more than 20,000 files, and the Pyodide WebAssembly file is the one most likely to grow, so CI fails here first with the file named instead of at deploy time; the paths in public/.assetsignore are left out first, just as Wrangler leaves them out.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

/** One built file: its path inside dist and its size in bytes. */
export interface DistFile {
  path: string
  bytes: number
}

/** Cloudflare's largest asset file on the free plan: 25 MiB. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024

/** Cloudflare's most files in one version on the free plan. */
export const MAX_FILES = 20_000

/** Pages that only test builds make; they must never go online. */
const TEST_PAGES = /^(runner|arena|fight|typed|map|between)\.html$/

/** Returns the files Wrangler would upload: everything not under a path listed in .assetsignore. */
export function uploadable(files: DistFile[], ignored: string[]): DistFile[] {
  const prefixes = ignored.map((line) => line.trim().replace(/\/$/, '')).filter((line) => line !== '')
  return files.filter((file) => !prefixes.some((prefix) => file.path === prefix || file.path.startsWith(`${prefix}/`)))
}

/** Returns each problem with the files that would be uploaded; an empty list means the build can go online. */
export function checkDist(files: DistFile[]): string[] {
  const problems: string[] = []
  if (files.length > MAX_FILES) problems.push(`${files.length} files is over Cloudflare's limit of ${MAX_FILES}`)
  for (const file of files) {
    if (file.bytes > MAX_FILE_BYTES) problems.push(`${file.path} is ${file.bytes} bytes, over Cloudflare's 25 MiB limit`)
    if (file.path.startsWith('.vite/')) problems.push(`${file.path} is a build-only file and would be uploaded`)
    if (TEST_PAGES.test(file.path)) problems.push(`${file.path} is a test page and would be uploaded`)
  }
  return problems
}

// Lists every file under a folder with its path relative to the root and its size.
function walk(root: string, folder = root): DistFile[] {
  return readdirSync(folder).flatMap((name) => {
    const full = join(folder, name)
    const stat = statSync(full)
    return stat.isDirectory() ? walk(root, full) : [{ path: relative(root, full).split('\\').join('/'), bytes: stat.size }]
  })
}

// Reads the real build, prints the five largest files and fails on any problem.
function main(): void {
  const dist = join(fileURLToPath(new URL('..', import.meta.url)), 'dist')
  const ignored = readFileSync(join(dist, '.assetsignore'), 'utf8').split('\n')
  const files = uploadable(walk(dist), ignored)
  const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 5)
  console.log(`${files.length} files to upload. Largest:`)
  for (const file of largest) console.log(`  ${file.path} ${(file.bytes / 1024 / 1024).toFixed(2)} MiB`)
  const problems = checkDist(files)
  for (const problem of problems) console.error(problem)
  if (problems.length > 0) process.exit(1)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
