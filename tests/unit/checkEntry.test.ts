/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.9
 * Intent: Tests the build check that keeps Phaser, CodeMirror, The Repo, every game screen past the title and the sound recipes out of the first screen's download.
 * Decision: Feeds the check small made-up build manifests, so each rule is proven without running a build; CI runs the same check on the real build. The size budgets are checked the same way, with sizes passed in. Version 1.4: every lazy screen must have a lazy chunk of its own, named in the failure when it doesn't, and the check's list of screens must match the app's list of screen loaders. Version 1.5 (stage 5): The Repo's own chunk check folds into the lazy screen tests, failures and the size list name screens in plain words (the between floors screen, The Repo), and the first screen must carry no challenge prompt, bug report or senior dev note, named by file and source when one slips in. Version 1.6 (stage 5, Task 9): the Rubber Duck's lines and every known wrong answer's why line are among the game's words, so a stray import of the Duck or its fingerprints into the first screen is named. Version 1.7 (stage 5, Task 10): the Duck's note (its words, fingerprints and sketch) has a lazy chunk of its own that neither the first screen nor the typed screen loads up front. Version 1.8 (stage 5, Task 12): the first screen budget is set from stage 5's final size, 90.0 kB, plus 2. Version 1.9 (stage 6, Task 3): every walkthrough step's words are among the game's words, labelled by the tier's name, so a stray import of the walkthroughs into the first screen is named.
 */
import { expect, test } from 'vitest'
import { BUDGETS, GAME_WORDS, LAZY_SCREENS, LAZY_SCREEN_NAMES, REPO_ONLY_WORDS, entryFiles, gameWordsInEntry, heavyInEntry, lazyScreenProblems, duckChunkProblems, overBudget, searchablePiece, soundChunkProblems, wordsInEntry, type Manifest } from '../../scripts/check-entry.ts'
import { SCREEN_LOADERS } from '../../src/app/prefetchScreens.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { BUG_REPORTS } from '../../src/content/bugReports.ts'
import { SENIOR_DEV_NOTES } from '../../src/content/seniorDevNotes.ts'
import { DUCK_LINES } from '../../src/runner/duck.ts'
import { PERK_WORDS } from '../../src/content/perkWords.ts'
import { REFERENCE_CARDS } from '../../src/content/reference.ts'
import { WALKTHROUGHS } from '../../src/content/walkthroughs.ts'
import { TIER_NAMES } from '../../src/screens/between/words.ts'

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

// Checks the budgets are the ones the design set, in kB gzip; the first screen's is its stage 5 final size (90.0) plus 2.
test('the budgets are 92, 6, 430 and 130 kB gzip', () => {
  expect(BUDGETS).toEqual({ entryJs: 92, entryCss: 6, phaser: 430, codemirror: 130 })
})

// Checks sizes at or under every budget pass.
test('overBudget finds nothing at or under each budget', () => {
  expect(overBudget({ entryJs: 92, entryCss: 6, phaser: 430, codemirror: 130 })).toEqual([])
  expect(overBudget({ entryJs: 90, entryCss: 4.9, phaser: 411.2, codemirror: 121.3 })).toEqual([])
})

// Checks each part over its budget is named with its size and its budget.
test('overBudget names each part over its budget with both numbers', () => {
  expect(overBudget({ entryJs: 92.1, entryCss: 6, phaser: 431, codemirror: 140.5 })).toEqual([
    'First screen JavaScript is 92.1 kB gzip, over its 92 kB budget.',
    'Phaser is 431 kB gzip, over its 430 kB budget.',
    'CodeMirror is 140.5 kB gzip, over its 130 kB budget.',
  ])
  expect(overBudget({ entryJs: 1, entryCss: 7, phaser: 1, codemirror: 1 })).toEqual(['First screen CSS is 7 kB gzip, over its 6 kB budget.'])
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

/** The Duck's note's source path, as the manifest names it. */
const DUCK = 'src/screens/typed/DuckNote.tsx'

/** The typed screen's source path, as the manifest names it. */
const TYPED = 'src/screens/TypedScreen.tsx'

// Checks the Duck's note passes with a lazy chunk of its own, and fails when it has none, or when the first screen or the typed screen loads it up front.
test('duckChunkProblems wants the Duck note in a lazy chunk the typed screen loads later', () => {
  const typed = { file: 'assets/TypedScreen.js', isDynamicEntry: true, dynamicImports: [DUCK] }
  const withDuck: Manifest = { ...lazy, [TYPED]: typed, [DUCK]: { file: 'assets/DuckNote.js', isDynamicEntry: true } }
  expect(duckChunkProblems(withDuck, 'index.html')).toEqual([])
  expect(duckChunkProblems({ ...lazy, [TYPED]: typed }, 'index.html')).toEqual(["The Duck's note has no lazy chunk of its own."])
  const eagerTyped: Manifest = { ...withDuck, [TYPED]: { ...typed, imports: [DUCK] } }
  expect(duckChunkProblems(eagerTyped, 'index.html')).toEqual(["The typed screen loads the Duck's note up front."])
  const eager: Manifest = { ...withDuck, 'index.html': { ...withDuck['index.html'], imports: ['_shared.js', DUCK] } }
  expect(duckChunkProblems(eager, 'index.html')).toEqual(["The first screen loads the Duck's note up front."])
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

/** The Repo's screen module, as the manifest keys it. */
const REPO = 'src/screens/RepoScreen.tsx'

// Checks the check's list of lazy screens is the app's list of screen loaders, so a new lazy screen can't skip the check.
test('LAZY_SCREENS names every screen the app loads later', () => {
  expect(Object.keys(LAZY_SCREENS).sort()).toEqual(Object.keys(SCREEN_LOADERS).sort())
  expect(LAZY_SCREENS.repo).toBe(REPO)
})

// Checks every lazy screen has a name in plain words, with no code key like betweenFloors left in it.
test('LAZY_SCREEN_NAMES reads as plain words', () => {
  expect(LAZY_SCREEN_NAMES).toEqual({
    map: 'the map screen',
    fight: 'the fight screen',
    typed: 'the typed screen',
    report: 'the report screen',
    reward: 'the reward screen',
    shop: 'the shop screen',
    rest: 'the rest screen',
    betweenFloors: 'the between floors screen',
    runEnd: 'the run end screen',
    repo: 'The Repo',
  })
})

// Checks a build passes only when every lazy screen has its own chunk, and a missing one is named in plain words with its path.
test('everyLazyScreenHasItsOwnChunk', () => {
  expect(lazyScreenProblems(withScreens, 'index.html')).toEqual([])
  expect(heavyInEntry(withScreens, 'index.html')).toEqual([])
  for (const [screen, path] of Object.entries(LAZY_SCREENS)) {
    const { [path]: _gone, ...missing } = withScreens
    const name = LAZY_SCREEN_NAMES[screen as keyof typeof LAZY_SCREENS]
    expect(lazyScreenProblems(missing, 'index.html')).toEqual([`${name[0].toUpperCase()}${name.slice(1)} (${path}) has no lazy chunk of its own.`])
  }
  const { [LAZY_SCREENS.betweenFloors]: _between, ...noBetween } = withScreens
  expect(lazyScreenProblems(noBetween, 'index.html')).toEqual(['The between floors screen (src/screens/BetweenFloorsScreen.tsx) has no lazy chunk of its own.'])
  const { [REPO]: _repo, ...noRepo } = withScreens
  expect(lazyScreenProblems(noRepo, 'index.html')).toEqual(['The Repo (src/screens/RepoScreen.tsx) has no lazy chunk of its own.'])
})

// Checks a lazy screen the first screen imports up front is caught and named, The Repo by the heavy check too.
test('lazyScreenProblems names a screen the first screen imports up front', () => {
  const map = LAZY_SCREENS.map
  const eager: Manifest = { ...withScreens, 'index.html': { ...withScreens['index.html'], imports: ['_shared.js', map] } }
  expect(lazyScreenProblems(eager, 'index.html')).toEqual([`The first screen loads the map screen (${map}) up front.`])
  const eagerRepo: Manifest = { ...withScreens, 'index.html': { ...withScreens['index.html'], imports: ['_shared.js', REPO] } }
  expect(lazyScreenProblems(eagerRepo, 'index.html')).toEqual([`The first screen loads The Repo (${REPO}) up front.`])
  expect(heavyInEntry(eagerRepo, 'index.html')).toEqual([REPO])
})

// Checks the searched piece of a text is its longest run free of the characters a bundler may escape, and that short code like break is not searched.
test('searchablePiece skips escapable characters and short code', () => {
  expect(searchablePiece('Return a new list of my heads with every "knot" taken out, in the same order.')).toBe('Return a new list of my heads with every ')
  expect(searchablePiece('break')).toBeNull()
  expect(searchablePiece('x = 5')).toBeNull()
})

// Checks the game's words are listed for the check: every challenge prompt, every bug report, every senior dev note line, every Rubber Duck line and every known mistake.
test('GAME_WORDS lists every prompt, bug report and senior dev note', () => {
  const labels = GAME_WORDS.map((word) => word.label)
  for (const id of Object.keys(PYTHON_CHALLENGES)) expect(labels).toContain(`the ${id} challenge prompt`)
  for (const bug of Object.keys(BUG_REPORTS)) expect(labels).toContain(`the ${bug} bug report`)
  for (const key of Object.keys(SENIOR_DEV_NOTES)) expect(labels).toContain(`the senior dev's ${key} note`)
  for (const key of Object.keys(DUCK_LINES)) expect(labels).toContain(`the Rubber Duck's ${key} line`)
  for (const [id, challenge] of Object.entries(PYTHON_CHALLENGES)) if (challenge.wrongAnswers.length > 0) expect(labels).toContain(`the ${id} known mistakes`)
  for (const word of GAME_WORDS) expect(word.text.length, word.label).toBeGreaterThanOrEqual(12)
})

// Checks every walkthrough step's words are among the game's words, labelled by the tier's name, so a stray import of the walkthroughs into the first screen is named.
test('GAME_WORDS lists every walkthrough line', () => {
  const labels = GAME_WORDS.map((word) => word.label)
  for (const walkthrough of Object.values(WALKTHROUGHS)) {
    const label = `the ${TIER_NAMES[walkthrough.tier]} walkthrough`
    expect(labels).toContain(label)
    const steps = walkthrough.parts.flatMap((part) => part.steps)
    expect(GAME_WORDS.filter((word) => word.label === label)).toHaveLength(steps.length)
  }
  const say = WALKTHROUGHS[3].parts[0].steps[0].say
  expect(gameWordsInEntry([{ file: 'assets/main.js', text: `s(${JSON.stringify(say)})` }])).toEqual(['assets/main.js carries the Loops walkthrough.'])
})

// Checks the first screen's code passes with none of the game's words, and that a challenge prompt, a bug report fix line or a senior dev note is named with its file when it slips in, however the bundler quotes it.
test('firstScreenHasNoChallengeWords', () => {
  expect(gameWordsInEntry([{ file: 'assets/main.js', text: 'const a = "Debug Dungeon"; for (;;) { break }; let x = 5' }])).toEqual([])
  const prompt = PYTHON_CHALLENGES['hydra-1'].prompt
  expect(gameWordsInEntry([{ file: 'assets/main.js', text: `x(${JSON.stringify(prompt)})` }])).toEqual(['assets/main.js carries the hydra-1 challenge prompt.'])
  const fix = BUG_REPORTS.offByOneSpider.fix
  expect(gameWordsInEntry([{ file: 'assets/main.js', text: 'ok' }, { file: 'assets/shared.js', text: `y('${fix}')` }])).toEqual(['assets/shared.js carries the offByOneSpider bug report.'])
  const note = SENIOR_DEV_NOTES['map-first'].lines[1]
  expect(gameWordsInEntry([{ file: 'assets/main.js', text: `z(${JSON.stringify(note)})` }])).toEqual(["assets/main.js carries the senior dev's map-first note."])
  expect(gameWordsInEntry([{ file: 'assets/main.js', text: `d(${JSON.stringify(DUCK_LINES.RecursionError)})` }])).toEqual(["assets/main.js carries the Rubber Duck's RecursionError line."])
  const why = PYTHON_CHALLENGES['golem-parts'].wrongAnswers[0].why
  expect(gameWordsInEntry([{ file: 'assets/main.js', text: `w(${JSON.stringify(why)})` }])).toEqual(['assets/main.js carries the golem-parts known mistakes.'])
})
