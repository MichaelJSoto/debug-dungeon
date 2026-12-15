/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Tests the build check that keeps Phaser and CodeMirror out of the first screen's download.
 * Decision: Feeds the check small made-up build manifests, so each rule is proven without running a build; CI runs the same check on the real build.
 */
import { expect, test } from 'vitest'
import { entryFiles, heavyInEntry, type Manifest } from '../../scripts/check-entry.ts'

// A build where Phaser and CodeMirror are only reached through dynamic imports, as the game ships.
const lazy: Manifest = {
  'index.html': { file: 'assets/main.js', isEntry: true, imports: ['_shared.js'], dynamicImports: ['node_modules/phaser/dist/phaser.esm.js', 'src/ui/CodeMirrorEditor.tsx'] },
  '_shared.js': { file: 'assets/shared.js' },
  'node_modules/phaser/dist/phaser.esm.js': { file: 'assets/phaser.esm.js', isDynamicEntry: true },
  'src/ui/CodeMirrorEditor.tsx': { file: 'assets/CodeMirrorEditor.js', isDynamicEntry: true, imports: ['node_modules/@codemirror/view/dist/index.js'] },
  'node_modules/@codemirror/view/dist/index.js': { file: 'assets/view.js' },
}

// Checks the entry's files are the entry chunk plus every chunk it statically imports, and nothing it loads later.
test('entryFiles follows static imports only', () => {
  expect(entryFiles(lazy, 'index.html').sort()).toEqual(['assets/main.js', 'assets/shared.js'])
})

// Checks a lazy build passes.
test('heavyInEntry finds nothing when Phaser and CodeMirror load later', () => {
  expect(heavyInEntry(lazy, 'index.html')).toEqual([])
})

// Checks a static import of Phaser, even through a shared chunk, is caught and named.
test('heavyInEntry names Phaser when the first screen pulls it in', () => {
  const eager: Manifest = { ...lazy, '_shared.js': { file: 'assets/shared.js', imports: ['node_modules/phaser/dist/phaser.esm.js'] } }
  expect(heavyInEntry(eager, 'index.html')).toEqual(['node_modules/phaser/dist/phaser.esm.js'])
})

// Checks a static import of a CodeMirror package is caught too.
test('heavyInEntry names CodeMirror when the first screen pulls it in', () => {
  const eager: Manifest = { ...lazy, 'index.html': { ...lazy['index.html'], imports: ['_shared.js', 'node_modules/@codemirror/view/dist/index.js'] } }
  expect(heavyInEntry(eager, 'index.html')).toEqual(['node_modules/@codemirror/view/dist/index.js'])
})

// Checks a missing entry is an error rather than a silent pass.
test('entryFiles throws when the entry is not in the manifest', () => {
  expect(() => entryFiles(lazy, 'missing.html')).toThrow(/missing\.html/)
})
