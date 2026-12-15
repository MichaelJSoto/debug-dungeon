/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Guards the arena's lazy load: only the arena scene imports Phaser, and the scene and its drawing code are only ever loaded with a dynamic import.
 * Decision: Reads the source files rather than the build, so the rule holds even before a screen uses the arena, and a stray static import fails here with the file named. Paths are compared with forward slashes, so the check reads the same on Windows, Mac and Linux.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { expect, test } from 'vitest'

const SRC = join(import.meta.dirname, '../../src')

// Lists every TypeScript file under a folder.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

// Names a source file by its path inside src, always with forward slashes.
function nameInSrc(path: string): string {
  return relative(SRC, path).split(sep).join('/')
}

// Returns the modules a file loads with a static import that brings in code (not import type).
function staticImports(path: string): string[] {
  return [...readFileSync(path, 'utf8').matchAll(/^import\s+(?!type\b)[^;]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1])
}

// Checks Phaser is statically imported only by the arena scene.
test('only ArenaScene statically imports phaser', () => {
  const importers = sourceFiles(SRC).filter((f) => staticImports(f).includes('phaser'))
  expect(importers.map(nameInSrc)).toEqual(['arena/ArenaScene.ts'])
})

// Checks nothing outside the scene statically imports the scene or the sketch drawing.
test('ArenaScene and drawSketch are only reached through the dynamic import in mountArena', () => {
  for (const file of sourceFiles(SRC)) {
    const name = nameInSrc(file)
    for (const spec of staticImports(file)) {
      if (spec.endsWith('/ArenaScene.ts') || spec === './ArenaScene.ts') expect.fail(`${name} statically imports ArenaScene`)
      if ((spec.endsWith('/drawSketch.ts') || spec === './drawSketch.ts') && name !== 'arena/ArenaScene.ts') expect.fail(`${name} statically imports drawSketch`)
    }
  }
  expect(readFileSync(join(SRC, 'arena/mountArena.ts'), 'utf8')).toContain("import('phaser')")
})
