/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.9
 * Intent: Build check that keeps Phaser, CodeMirror, every game screen past the title (The Repo among them), the sound recipes and the game's words (challenge prompts, bug reports, senior dev notes) out of the first screen's download, prints the gzip size of each part and fails when a part is over its budget.
 * Decision: Reads Vite's build manifest and follows only static imports from the game's entry, so a stray import anywhere in the first screen's chunks fails CI with the module named; Node runs this file directly by stripping its types. The budgets come from the Stage 3 design and sit a little above today's sizes, so a real jump fails CI while normal drift does not. The Repo must have a lazy chunk of its own (a module bundled into another chunk has no manifest entry, so a missing chunk means it was pulled in), and the words only The Repo shows (perk words, reference concepts) must not appear in the first screen's code, which catches a stray import of its content that the manifest can't show. The sound recipes and player get the same lazy chunk check, since the first screen budget had about 1 kB left when sound arrived and only a small provider may stay in it. Version 1.4: every screen past the title loads later (stage 5), so each one gets the same lazy chunk check, named by its screen and source path when it fails, and is listed under "Loads later" with its size; the list matches the app's own screen loaders, which a test checks. Version 1.5 (stage 5): The Repo's own chunk check is gone, since the lazy screen check covers it; screens are named in plain words (the between floors screen, The Repo) in failures and in the size list. The first screen must carry none of the game's words: no challenge prompt, no bug report (what it did, or its fix line) and no senior dev note, so floor 3's words can never land there; a slip is named by file and source. Each text is searched by its longest run with no quote, backslash, dollar sign, newline or other character a bundler might escape, so the check holds however the string is quoted, and a run under 12 characters (break, x = 5) is too common in code to name and is skipped. The first screen budget drops to its size after the words moved out, plus 2 kB. Version 1.6 (stage 5, Task 9): the Rubber Duck's longer lines and every known wrong answer's why line (which its fingerprints file carries) join the game's words, so the Duck's words load only with the typed screen. Version 1.7 (stage 5, Task 10): the Duck's note (its words, fingerprints and sketch) gets a lazy chunk check of its own, which the typed screen must not load up front either, since the note downloads only once a failed run shows Ask the duck; it is listed under "Loads later" with its size. Version 1.8 (stage 5, Task 12): the first screen budget is set again from the stage's final size, 90.0 kB (89,999 bytes), plus 2 kB. Version 1.9 (stage 6, Task 3): every walkthrough step's words join the game's words, labelled by the tier's name (the Loops walkthrough), so the walkthroughs load only with the typed screen and a stray import into the first screen is named.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { PYTHON_CHALLENGES } from '../src/challenges/python/index.ts'
import { BUG_REPORTS } from '../src/content/bugReports.ts'
import { PERK_WORDS } from '../src/content/perkWords.ts'
import { REFERENCE_CARDS } from '../src/content/reference.ts'
import { SENIOR_DEV_NOTES } from '../src/content/seniorDevNotes.ts'
import { WALKTHROUGHS } from '../src/content/walkthroughs.ts'
import { TIER_NAMES } from '../src/screens/between/words.ts'
import { DUCK_LINES } from '../src/runner/duck.ts'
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

/** Every lazy screen's name in plain words, as it reads inside a sentence. */
export const LAZY_SCREEN_NAMES: Record<LazyScreen, string> = {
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
}

/** The sound recipes and Web Audio player, which load on the player's first press. */
const SOUND = 'src/sound/sfx.ts'

/** The Rubber Duck's note, its words, fingerprints and sketch, which load once a failed run shows Ask the duck. */
const DUCK_NOTE = 'src/screens/typed/DuckNote.tsx'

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

// Returns a name with its first letter in capitals, to start a sentence.
function capitalized(name: string): string {
  return name[0].toUpperCase() + name.slice(1)
}

/** Returns what is wrong with any lazy screen's chunk, each named in plain words with its source path; empty means every screen loads later. */
export function lazyScreenProblems(manifest: Manifest, entry: string): string[] {
  return (Object.entries(LAZY_SCREENS) as [LazyScreen, string][]).flatMap(([screen, key]) => {
    const name = `${LAZY_SCREEN_NAMES[screen]} (${key})`
    return lazyChunkProblems(manifest, entry, key, capitalized(name), name)
  })
}

/** Returns what is wrong with the sound module's chunk (recipes and player), the same way; empty means it loads on the first press. */
export function soundChunkProblems(manifest: Manifest, entry: string): string[] {
  return lazyChunkProblems(manifest, entry, SOUND, 'The sound module', 'the sound module')
}

/** Returns what is wrong with the Duck's note's chunk, the same way, and also when the typed screen loads it up front; empty means it loads once Ask the duck shows. */
export function duckChunkProblems(manifest: Manifest, entry: string): string[] {
  const problems = lazyChunkProblems(manifest, entry, DUCK_NOTE, "The Duck's note", "the Duck's note")
  if (problems.length > 0) return problems
  return entryKeys(manifest, LAZY_SCREENS.typed).includes(DUCK_NOTE) ? ["The typed screen loads the Duck's note up front."] : []
}

/** Returns the words from the list that appear in any of the given file contents. */
export function wordsInEntry(contents: readonly string[], words: readonly string[]): string[] {
  return words.filter((word) => contents.some((text) => text.includes(word)))
}

/** One piece of the game's words to look for, with what it is. */
export interface GameWord {
  label: string
  text: string
}

/** Characters a bundler may escape or swap inside a string, so a search never crosses them. */
const ESCAPABLE = /[\n\r"'`\\$\u0080-\uffff]/

/** The shortest piece worth searching for; shorter ones (break, x = 5) are everyday code. */
const SHORTEST_PIECE = 12

/** Returns the longest run of a text with no character a bundler may escape, or null when that run is too short to name. */
export function searchablePiece(text: string): string | null {
  const longest = text.split(ESCAPABLE).reduce((best, piece) => (piece.length > best.length ? piece : best), '')
  return longest.length >= SHORTEST_PIECE ? longest : null
}

// Makes the words to look for from labelled texts, keeping only texts with a piece long enough to search.
function gameWords(texts: [label: string, text: string][]): GameWord[] {
  return texts.flatMap(([label, text]) => {
    const piece = searchablePiece(text)
    return piece === null ? [] : [{ label, text: piece }]
  })
}

/** The game's words that must stay out of the first screen: every challenge prompt, every bug report's what it did and fix line, every senior dev note line, every Rubber Duck line, every known wrong answer's why line and every walkthrough step's words. */
export const GAME_WORDS: readonly GameWord[] = gameWords([
  ...Object.values(PYTHON_CHALLENGES).map((challenge): [string, string] => [`the ${challenge.id} challenge prompt`, challenge.prompt]),
  ...Object.entries(BUG_REPORTS).flatMap(([bug, report]): [string, string][] => [
    [`the ${bug} bug report`, report.whatItDid],
    [`the ${bug} bug report`, report.fix],
  ]),
  ...Object.entries(SENIOR_DEV_NOTES).flatMap(([key, note]) => note.lines.map((line): [string, string] => [`the senior dev's ${key} note`, line])),
  ...Object.entries(DUCK_LINES).map(([key, line]): [string, string] => [`the Rubber Duck's ${key} line`, line]),
  ...Object.values(PYTHON_CHALLENGES).flatMap((challenge) => challenge.wrongAnswers.map((wrong): [string, string] => [`the ${challenge.id} known mistakes`, wrong.why])),
  ...Object.values(WALKTHROUGHS).flatMap((walkthrough) =>
    walkthrough.parts.flatMap((part) => part.steps.map((step): [string, string] => [`the ${TIER_NAMES[walkthrough.tier]} walkthrough`, step.say])),
  ),
])

/** Returns one line for each first-screen file that carries any of the game's words, naming the file and whose words they are; empty means none slipped in. */
export function gameWordsInEntry(files: readonly { file: string; text: string }[]): string[] {
  return files.flatMap(({ file, text }) => [...new Set(GAME_WORDS.filter((word) => text.includes(word.text)).map((word) => word.label))].map((label) => `${file} carries ${label}.`))
}

/** Gzip budgets in kB: the first screen's JavaScript and CSS, and the two parts that load later. The first screen's JavaScript is 92: 90.0 kB measured at the end of stage 5 (floor 3 and the Rubber Duck, with every screen past the title and the game's words loading later), plus 2 kB for normal drift, so a real jump fails CI. */
export const BUDGETS = { entryJs: 92, entryCss: 6, phaser: 430, codemirror: 130 } as const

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
  const chunkProblems = [...lazyScreenProblems(manifest, 'index.html'), ...soundChunkProblems(manifest, 'index.html'), ...duckChunkProblems(manifest, 'index.html')]
  if (chunkProblems.length > 0) {
    for (const line of chunkProblems) console.error(line)
    process.exit(1)
  }
  const first = entryFiles(manifest, 'index.html').filter((file) => file.endsWith('.js'))
  const firstCode = first.map((file) => ({ file, text: readFileSync(join(dist, file), 'utf8') }))
  const stray = wordsInEntry(
    firstCode.map((code) => code.text),
    REPO_ONLY_WORDS,
  )
  if (stray.length > 0) {
    console.error(`The first screen carries words only The Repo shows: ${stray.join(' | ')}`)
    process.exit(1)
  }
  const words = gameWordsInEntry(firstCode)
  if (words.length > 0) {
    for (const line of words) console.error(`The first screen should load the game's words later: ${line}`)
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
    console.log(`Loads later: ${manifest[key].file} ${gzipKb(dist, manifest[key].file)} kB gzip (${LAZY_SCREEN_NAMES[screen as LazyScreen]})`)
  }
  console.log(`Loads later: ${manifest[SOUND].file} ${gzipKb(dist, manifest[SOUND].file)} kB gzip (sound, on the first press)`)
  console.log(`Loads later: ${manifest[DUCK_NOTE].file} ${gzipKb(dist, manifest[DUCK_NOTE].file)} kB gzip (the Duck's note, once Ask the duck shows)`)
  const over = overBudget({ entryJs: total, entryCss: cssTotal, ...later })
  if (over.length > 0) {
    for (const line of over) console.error(line)
    process.exit(1)
  }
  console.log('Every part is within its budget.')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
