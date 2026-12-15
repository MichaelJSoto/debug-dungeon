/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the build check that keeps the uploaded site inside Cloudflare's free plan limits and free of build-only files.
 * Decision: checkDist works on a plain list of paths and sizes, so every limit is tested without building the site.
 */
import { expect, test } from 'vitest'
import { checkDist, MAX_FILE_BYTES, MAX_FILES, uploadable } from '../../scripts/check-dist.ts'

// Checks a small, clean build passes.
test('passes small files', () => {
  expect(checkDist([{ path: 'index.html', bytes: 900 }, { path: 'assets/index-abc.js', bytes: 90_000 }])).toEqual([])
})

// Checks a file over Cloudflare's 25 MiB limit is named.
test('names a file over 25 MiB', () => {
  expect(MAX_FILE_BYTES).toBe(26_214_400)
  const problems = checkDist([{ path: 'pyodide/314.0.8/huge.wasm', bytes: MAX_FILE_BYTES + 1 }])
  expect(problems).toHaveLength(1)
  expect(problems[0]).toContain('pyodide/314.0.8/huge.wasm')
})

// Checks a file exactly at the limit still passes.
test('passes a file exactly at 25 MiB', () => {
  expect(checkDist([{ path: 'a.wasm', bytes: MAX_FILE_BYTES }])).toEqual([])
})

// Checks a build over 20,000 files is caught with the count.
test('names the count over 20,000 files', () => {
  expect(MAX_FILES).toBe(20_000)
  const files = Array.from({ length: MAX_FILES + 1 }, (_, i) => ({ path: `f${i}.js`, bytes: 1 }))
  const problems = checkDist(files)
  expect(problems).toHaveLength(1)
  expect(problems[0]).toContain('20001')
})

// Checks build-only files and test pages are caught if they would be uploaded.
test('flags the build manifest and test pages', () => {
  const problems = checkDist([
    { path: '.vite/manifest.json', bytes: 10 },
    { path: 'runner.html', bytes: 10 },
    { path: 'between.html', bytes: 10 },
    { path: 'index.html', bytes: 10 },
    { path: '404.html', bytes: 10 },
  ])
  expect(problems).toHaveLength(3)
  expect(problems.join(' ')).toContain('.vite/manifest.json')
  expect(problems.join(' ')).toContain('runner.html')
})

// Checks paths listed in .assetsignore are left out of the upload before the limits are checked.
test('uploadable drops ignored folders', () => {
  const files = [
    { path: '.vite/manifest.json', bytes: 10 },
    { path: 'index.html', bytes: 10 },
  ]
  expect(uploadable(files, ['.vite', ''])).toEqual([{ path: 'index.html', bytes: 10 }])
})
