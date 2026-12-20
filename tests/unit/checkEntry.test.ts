/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.4
 * Intent: Tests the build check that keeps Phaser, CodeMirror, The Repo, every game screen past the title and the sound recipes out of the first screen's download.
 * Decision: Feeds the check small made-up build manifests, so each rule is proven without running a build; CI runs the same check on the real build. The size budgets are checked the same way, with sizes passed in. Version 1.4: every lazy screen must have a lazy chunk of its own, named in the failure when it doesn't, and the check's list of screens must match the app's list of screen loaders.
 */
import { expect, test } from 'vitest'
import { BUDGETS, LAZY_SCREENS, REPO_ONLY_WORDS, entryFiles, heavyInEntry, lazyScreenProblems, overBudget, repoChunkProblems, soundChunkProblems, wordsInEntry, type Manifest } from '../../scripts/check-entry.ts'
import { SCREEN_LOADERS } from '../../src/app/prefetchScreens.ts'
import { PERK_WORDS } from '../../src/content/perkWords.ts'
import { REFERENCE_CARDS } from '../../src/content/reference.ts'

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

/** The Repo's screen module, as the manifest keys it. */
const REPO = 'src/screens/RepoScreen.tsx'

// A build where The Repo is reached only through a dynamic import and has its own chunk, as the game ships.
const withRepo: Manifest = {
  ...lazy,
  'index.html': { ...lazy['index.html'], dynamicImports: [...(lazy['index.html'].dynamicImports ?? []), REPO] },
  [REPO]: { file: 'assets/RepoScreen.js', isDynamicEntry: true, imports: ['index.html'] },
}

// Checks a build with The Repo in its own lazy chunk passes.
test('repoChunkProblems finds nothing when The Repo loads later', () => {
  expect(repoChunkProblems(withRepo, 'index.html')).toEqual([])
  expect(heavyInEntry(withRepo, 'index.html')).toEqual([])
})

// Checks a build with no chunk for The Repo fails, since that means the screen was bundled into the first screen.
test('repoChunkProblems names a Repo with no chunk of its own', () => {
  expect(repoChunkProblems(lazy, 'index.html')).toEqual(['The Repo has no lazy chunk of its own.'])
})

// Checks a static import of The Repo from the first screen is caught, by the chunk check and the heavy check.
test('repoChunkProblems names a Repo the first screen imports up front', () => {
  const eager: Manifest = { ...withRepo, 'index.html': { ...withRepo['index.html'], imports: ['_shared.js', REPO] } }
  expect(repoChunkProblems(eager, 'index.html')).toEqual(['The first screen loads The Repo up front.'])
  expect(heavyInEntry(eager, 'index.html')).toEqual([REPO])
})

/** The sound recipes and player, as the manifest keys them. */
const SOUND = 'src/sound/sfx.ts'

// Checks the sound module passes with a lazy chunk of its own, and fails when it has none or loads up front.
test('soundChunkProblems wants the sound module in a lazy chunk of its own', () => {
  const withSound: Manifest = { ...lazy, [SOUND]: { file: 'assets/sfx.js', isDynamicEntry: true, imports: ['index.html'] } }
  expect(soundChunkProblems(withSound, 'index.html')).toEqual([])
  expect(soundChunkProblems(lazy, 'index.html')).toEqual(['The sound module has no lazy chunk of its own.'])
  const eager: Manifest = { ...withSound, 'index.html': { ...withSound['index.html'], imports: ['_shared.js', SOUND] } }
  expect(soundChunkProblems(eager, 'index.html')).toEqual(['The first screen loads the sound module up front.'])
})

// Checks the words only The Repo shows are listed for the check: every perk's words and every reference card's concepts.
test('REPO_ONLY_WORDS lists the perk words and the reference concepts', () => {
  for (const words of Object.values(PERK_WORDS)) expect(REPO_ONLY_WORDS).toContain(words.text)
  for (const card of Object.values(REFERENCE_CARDS)) expect(REPO_ONLY_WORDS).toContain(card.concepts)
  expect(REPO_ONLY_WORDS).toContain('Prove this by beating')
})

// Checks words that belong to The Repo are found when the first screen's code carries them, and only those are named.
test('wordsInEntry names Repo-only words found in the first screen', () => {
  const words = ['Start every run with 5 more max HP.', 'Prove this by beating']
  expect(wordsInEntry(['const a = "Debug Dungeon"', 'let b = 1'], words)).toEqual([])
  expect(wordsInEntry(['const a = "Debug Dungeon"', 'x("Start every run with 5 more max HP.")'], words)).toEqual(['Start every run with 5 more max HP.'])
})

// A build where every lazy screen is reached only through a dynamic import and has its own chunk, as the game ships.
const withScreens: Manifest = {
  ...lazy,
  'index.html': { ...lazy['index.html'], dynamicImports: [...(lazy['index.html'].dynamicImports ?? []), ...Object.values(LAZY_SCREENS)] },
  ...Object.fromEntries(Object.values(LAZY_SCREENS).map((path) => [path, { file: `assets/${path.split('/').pop()}.js`, isDynamicEntry: true, imports: ['index.html'] }])),
}

// Checks the check's list of lazy screens is the app's list of screen loaders, so a new lazy screen can't skip the check.
test('LAZY_SCREENS names every screen the app loads later', () => {
  expect(Object.keys(LAZY_SCREENS).sort()).toEqual(Object.keys(SCREEN_LOADERS).sort())
  expect(LAZY_SCREENS.repo).toBe(REPO)
})

// Checks a build passes only when every lazy screen has its own chunk, and a missing one is named.
test('everyLazyScreenHasItsOwnChunk', () => {
  expect(lazyScreenProblems(withScreens, 'index.html')).toEqual([])
  for (const [screen, path] of Object.entries(LAZY_SCREENS)) {
    const { [path]: _gone, ...missing } = withScreens
    expect(lazyScreenProblems(missing, 'index.html')).toEqual([`The ${screen} screen (${path}) has no lazy chunk of its own.`])
  }
})

// Checks a lazy screen the first screen imports up front is caught and named.
test('lazyScreenProblems names a screen the first screen imports up front', () => {
  const map = LAZY_SCREENS.map
  const eager: Manifest = { ...withScreens, 'index.html': { ...withScreens['index.html'], imports: ['_shared.js', map] } }
  expect(lazyScreenProblems(eager, 'index.html')).toEqual([`The first screen loads the map screen (${map}) up front.`])
})
