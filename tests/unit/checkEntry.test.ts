/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Tests the build check that keeps Phaser and CodeMirror out of the first screen's download.
 * Decision: Feeds the check small made-up build manifests, so each rule is proven without running a build; CI runs the same check on the real build. The size budgets are checked the same way, with sizes passed in.
 */
import { expect, test } from 'vitest'
import { BUDGETS, entryFiles, heavyInEntry, overBudget, type Manifest } from '../../scripts/check-entry.ts'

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

// Checks the budgets are the ones the design set, in kB gzip.
test('the budgets are 115, 6, 430 and 130 kB gzip', () => {
  expect(BUDGETS).toEqual({ entryJs: 115, entryCss: 6, phaser: 430, codemirror: 130 })
})

// Checks sizes at or under every budget pass.
test('overBudget finds nothing at or under each budget', () => {
  expect(overBudget({ entryJs: 115, entryCss: 6, phaser: 430, codemirror: 130 })).toEqual([])
  expect(overBudget({ entryJs: 104.7, entryCss: 4.1, phaser: 411.2, codemirror: 121.3 })).toEqual([])
})

// Checks each part over its budget is named with its size and its budget.
test('overBudget names each part over its budget with both numbers', () => {
  expect(overBudget({ entryJs: 115.1, entryCss: 6, phaser: 431, codemirror: 140.5 })).toEqual([
    'First screen JavaScript is 115.1 kB gzip, over its 115 kB budget.',
    'Phaser is 431 kB gzip, over its 430 kB budget.',
    'CodeMirror is 140.5 kB gzip, over its 130 kB budget.',
  ])
  expect(overBudget({ entryJs: 1, entryCss: 7, phaser: 1, codemirror: 1 })).toEqual(['First screen CSS is 7 kB gzip, over its 6 kB budget.'])
})
