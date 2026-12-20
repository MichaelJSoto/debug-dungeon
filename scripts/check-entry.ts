/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.4
 * Intent: Build check that keeps Phaser, CodeMirror, every game screen past the title (The Repo among them) and the sound recipes out of the first screen's download, prints the gzip size of each part and fails when a part is over its budget.
 * Decision: Reads Vite's build manifest and follows only static imports from the game's entry, so a stray import anywhere in the first screen's chunks fails CI with the module named; Node runs this file directly by stripping its types. The budgets come from the Stage 3 design and sit a little above today's sizes, so a real jump fails CI while normal drift does not. The Repo must have a lazy chunk of its own (a module bundled into another chunk has no manifest entry, so a missing chunk means it was pulled in), and the words only The Repo shows (perk words, reference concepts) must not appear in the first screen's code, which catches a stray import of its content that the manifest can't show. The sound recipes and player get the same lazy chunk check, since the first screen budget had about 1 kB left when sound arrived and only a small provider may stay in it. Version 1.4: every screen past the title loads later (stage 5), so each one gets the same lazy chunk check, named by its screen and source path when it fails, and is listed under "Loads later" with its size; the list matches the app's own screen loaders, which a test checks.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { PERK_WORDS } from '../src/content/perkWords.ts'
import { REFERENCE_CARDS } from '../src/content/reference.ts'
import type { LazyScreen } from '../src/app/prefetchScreens.ts'

/** One chunk in Vite's build manifest. */
export interface ManifestChunk {
  file: string
  isEntry?: boolean
  isDynamicEntry?: boolean
  imports?: string[]
  dynamicImports?: string[]
  css?: string[]
}

/** Vite's build manifest, keyed by source module. */
export type Manifest = Record<string, ManifestChunk>

/** Modules too heavy for the first screen: they load when a fight or a typed round opens. */
const HEAVY = /phaser|codemirror/i

/** The Repo's screen, which loads only when The Repo opens. */
const REPO = 'src/screens/RepoScreen.tsx'

/** Every screen that loads later, by its screen name, with its source module as the manifest keys it. */
export const LAZY_SCREENS: Record<LazyScreen, string> = {
  map: 'src/screens/MapScreen.tsx',
  fight: 'src/screens/FightScreen.tsx',
  typed: 'src/screens/TypedScreen.tsx',
  report: 'src/screens/ReportScreen.tsx',
  reward: 'src/screens/RewardScreen.tsx',
  shop: 'src/screens/ShopScreen.tsx',
  rest: 'src/screens/RestScreen.tsx',
  betweenFloors: 'src/screens/BetweenFloorsScreen.tsx',
  runEnd: 'src/screens/RunEndScreen.tsx',
  repo: REPO,
}

/** The sound recipes and Web Audio player, which load on the player's first press. */
const SOUND = 'src/sound/sfx.ts'

/** Words only The Repo shows: every perk's words, every reference card's concepts and the dashed card's lead. */
export const REPO_ONLY_WORDS: readonly string[] = [
  ...Object.values(PERK_WORDS).map((perk) => perk.text),
  ...Object.values(REFERENCE_CARDS).map((card) => card.concepts),
  'Prove this by beating',
]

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
  return entryKeys(manifest, entry).filter((key) => key !== entry && (HEAVY.test(key) || key === REPO))
}

// Returns what is wrong with a module's lazy chunk: none of its own, or one the first screen loads up front; empty means it loads later. The name is given as it starts a sentence and as it reads inside one.
function lazyChunkProblems(manifest: Manifest, entry: string, key: string, name: string, inside: string): string[] {
  if (!manifest[key]?.isDynamicEntry) return [`${name} has no lazy chunk of its own.`]
  if (entryKeys(manifest, entry).includes(key)) return [`The first screen loads ${inside} up front.`]
  return []
}

/** Returns what is wrong with The Repo's chunk: none of its own, or one the first screen loads up front; empty means it loads later. */
export function repoChunkProblems(manifest: Manifest, entry: string): string[] {
  return lazyChunkProblems(manifest, entry, REPO, 'The Repo', 'The Repo')
}

/** Returns what is wrong with any lazy screen's chunk, each named by its screen and source path; empty means every screen loads later. */
export function lazyScreenProblems(manifest: Manifest, entry: string): string[] {
  return Object.entries(LAZY_SCREENS).flatMap(([screen, key]) => lazyChunkProblems(manifest, entry, key, `The ${screen} screen (${key})`, `the ${screen} screen (${key})`))
}

/** Returns what is wrong with the sound module's chunk (recipes and player), the same way; empty means it loads on the first press. */
export function soundChunkProblems(manifest: Manifest, entry: string): string[] {
  return lazyChunkProblems(manifest, entry, SOUND, 'The sound module', 'the sound module')
}

/** Returns the words from the list that appear in any of the given file contents. */
export function wordsInEntry(contents: readonly string[], words: readonly string[]): string[] {
  return words.filter((word) => contents.some((text) => text.includes(word)))
}

/** Gzip budgets in kB: the first screen's JavaScript and CSS, and the two parts that load later. */
export const BUDGETS = { entryJs: 115, entryCss: 6, phaser: 430, codemirror: 130 } as const

/** Measured gzip sizes in kB, one for each budget. */
export type BudgetSizes = Record<keyof typeof BUDGETS, number>

/** The name each budget is reported under. */
const BUDGET_NAMES: Record<keyof typeof BUDGETS, string> = {
  entryJs: 'First screen JavaScript',
  entryCss: 'First screen CSS',
  phaser: 'Phaser',
  codemirror: 'CodeMirror',
}

// Lists each part over its budget, with its size and the budget, in budget order.
export function overBudget(sizes: BudgetSizes): string[] {
  return (Object.keys(BUDGETS) as (keyof typeof BUDGETS)[])
    .filter((part) => sizes[part] > BUDGETS[part])
    .map((part) => `${BUDGET_NAMES[part]} is ${sizes[part]} kB gzip, over its ${BUDGETS[part]} kB budget.`)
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
  const chunkProblems = [...lazyScreenProblems(manifest, 'index.html'), ...soundChunkProblems(manifest, 'index.html')]
  if (chunkProblems.length > 0) {
    for (const line of chunkProblems) console.error(line)
    process.exit(1)
  }
  const first = entryFiles(manifest, 'index.html').filter((file) => file.endsWith('.js'))
  const stray = wordsInEntry(
    first.map((file) => readFileSync(join(dist, file), 'utf8')),
    REPO_ONLY_WORDS,
  )
  if (stray.length > 0) {
    console.error(`The first screen carries words only The Repo shows: ${stray.join(' | ')}`)
    process.exit(1)
  }
  const total = Math.round(first.reduce((sum, file) => sum + gzipKb(dist, file), 0) * 10) / 10
  console.log(`First screen JavaScript: ${total} kB gzip (${first.join(', ')})`)
  const css = [...new Set(entryKeys(manifest, 'index.html').flatMap((key) => manifest[key].css ?? []))]
  const cssTotal = Math.round(css.reduce((sum, file) => sum + gzipKb(dist, file), 0) * 10) / 10
  console.log(`First screen CSS: ${cssTotal} kB gzip (${css.join(', ')})`)
  const later = { phaser: 0, codemirror: 0 }
  for (const [key, chunk] of Object.entries(manifest)) {
    if (!chunk.isDynamicEntry || !HEAVY.test(key)) continue
    const size = gzipKb(dist, chunk.file)
    console.log(`Loads later: ${chunk.file} ${size} kB gzip`)
    later[/phaser/i.test(key) ? 'phaser' : 'codemirror'] = size
  }
  for (const [screen, key] of Object.entries(LAZY_SCREENS)) {
    console.log(`Loads later: ${manifest[key].file} ${gzipKb(dist, manifest[key].file)} kB gzip (the ${screen} screen)`)
  }
  console.log(`Loads later: ${manifest[SOUND].file} ${gzipKb(dist, manifest[SOUND].file)} kB gzip (sound, on the first press)`)
  const over = overBudget({ entryJs: total, entryCss: cssTotal, ...later })
  if (over.length > 0) {
    for (const line of over) console.error(line)
    process.exit(1)
  }
  console.log('Every part is within its budget.')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
