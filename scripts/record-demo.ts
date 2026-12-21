/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Records the README demo clips as GIFs in docs/media: by default the first day's moth fight, from the title to the bug report (demo.gif), and with the typed argument a Beginner typed round on the Dangling File Ghost, from the senior dev's walkthrough to the passing tests (demo-typed.gif).
 * Decision: Plays the production build (served by vite preview with the site's headers) in Chromium in a 1200 by 750 window, so the whole fight fits without scrolling, then scales it to 800 px wide, the way a player would with clicks and the turn playback left on, so the clip shows the game as it ships. ffmpeg then cuts the clip to start when the fight appears, speeds it up only as much as needed to fit in 12 seconds, builds a 64 color palette from what changes between frames and redraws only the changed area of each frame, which keeps the clip under 3 MB, and drops all metadata. Run with npm run record:demo where Playwright's Chromium and ffmpeg are installed. Version 1.1 (stage 6, Task 12): npm run record:demo -- typed records a second clip, kept beside the first, of at most 15 seconds (TYPED_CLIP_SECONDS) with the same width, palette, metadata strip and 3 MB check; any other argument, or none, records the moth fight exactly as before, from the production build. The typed clip needs a run standing in a typed round with a Rubber Duck to ask, which only a test build can open, so it builds its own test-mode bundle into a temporary folder (vite build --mode test) and serves that with vite preview. That bundle is the production bundle plus the test pages and the test start, which players never get, so the round on screen is the one players play; this is the one place the clip departs from "production build". A seeded run started through the address (src/app/testStart.ts) starts with no ducks, and ducks come only from a shop, so the clip opens the round on the between rooms test page instead, with the same address the browser checks use for the Beginner Ghost round (a seeded Beginner run whose save has Basics, Decisions and Loops proved, so the walkthrough that opens is the round's own) plus one duck. The Ghost is a floor 3 bug and the typed screen shows no floor number, so the round looks exactly as it does on floor 3. The answers are typed key by key at a steady pace: a first try that counts newlines, which a player would write and which misses the one test whose file has no newline at its end, then the fix the Duck points to, the line retyped to count with splitlines(), which is not the reference answer. The editor indents a new line itself, so the lines are typed with no leading spaces, and the editor's lines are checked against the intended code after each answer, so a recording never shows code typed wrong. The browser waits off camera until Python has booted, and the clip starts with the walkthrough in view.
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'

/** The longest the moth fight clip may run, in seconds. */
export const CLIP_SECONDS = 12
/** The longest the typed round clip may run, in seconds. */
export const TYPED_CLIP_SECONDS = 15
/** The clip's width in pixels; the height follows the page's shape. */
const WIDTH = 800
/** The browser window the clip is recorded in: wide enough for the desktop layout with no scrolling in a fight. */
const VIEWPORT = { width: 1200, height: 750 }
/** Frames per second in the GIF: smooth enough for card plays, small enough for the README. */
const FPS = 10
/** The largest GIF the README should carry, in bytes. */
const MAX_BYTES = 3 * 1024 * 1024
/** Where vite preview serves the build while recording. */
const PORT = 4174

/** The two README clips: the first day's moth fight and a Beginner typed round. */
export type ClipName = 'moth' | 'typed'

/** What each clip may be: its longest length in seconds, where it is written in the repo and its largest size in bytes. */
export const CLIPS: Record<ClipName, { seconds: number; output: string; maxBytes: number }> = {
  moth: { seconds: CLIP_SECONDS, output: 'docs/media/demo.gif', maxBytes: MAX_BYTES },
  typed: { seconds: TYPED_CLIP_SECONDS, output: 'docs/media/demo-typed.gif', maxBytes: MAX_BYTES },
}

/** The typed round's address on the test build: the between rooms page's Beginner Ghost round, as tests/e2e/typed.spec.ts opens it, with one Rubber Duck, as tests/e2e/support/screens.ts sets ducks. */
const TYPED_PATH = '/tests/e2e/between.html?screen=typed&bug=danglingFileGhost&difficulty=beginner&proved=1,2,3&ducks=1'
/** The milliseconds between keys as the answers are typed: a steady, unhurried typist. */
const KEY_DELAY = 70
/** How long Python may take to boot or run on a slow laptop. */
const PYTHON_WAIT = { timeout: 90_000 }

/** The first answer as typed, with no leading spaces since the editor indents each new line itself: it counts newlines, so a file with no newline at its end comes up one line short. */
const FIRST_TRY = 'def count_lines(path):\nwith open(path) as f:\nreturn f.read().count("\\n")'
/** The editor's lines once the first answer is in. */
const FIRST_TRY_LINES = ['def count_lines(path):', '    with open(path) as f:', '        return f.read().count("\\n")']
/** The last line as retyped after the Duck's note: it counts the lines themselves, so the last line counts with or without a newline. */
const FIX_LINE = 'return len(f.read().splitlines())'
/** The editor's lines once the fix is in. */
const FIX_LINES = ['def count_lines(path):', '    with open(path) as f:', '        return len(f.read().splitlines())']

/** What the GIF step needs: the recording, where to write the clip, when the recorded part starts, how long it runs and the clip's longest length in seconds (the moth clip's when left out). */
export interface ClipTimes {
  input: string
  output: string
  startMs: number
  fightMs: number
  seconds?: number
}

// Picks the clip from the script's arguments: typed records the typed round, anything else or nothing records the moth fight.
export function clipFor(args: readonly string[]): ClipName {
  return args[0] === 'typed' ? 'typed' : 'moth'
}

// Returns how much faster the recorded part must play to fit in the clip, never slower than normal speed.
export function speedFor(fightMs: number, seconds: number = CLIP_SECONDS): number {
  return Math.max(1, Math.ceil((fightMs / 1000 / seconds) * 10) / 10)
}

// Returns the ffmpeg arguments that cut, speed up, scale and palette the recording into a GIF with no metadata.
export function gifArgs(times: ClipTimes): string[] {
  const speed = speedFor(times.fightMs, times.seconds)
  const scaled = `setpts=PTS/${speed},fps=${FPS},scale=${WIDTH}:-1:flags=lanczos`
  return [
    '-y',
    '-ss', String(times.startMs / 1000),
    '-t', String(times.fightMs / 1000),
    '-i', times.input,
    '-filter_complex', `[0:v]${scaled},split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
    '-map_metadata', '-1',
    '-loop', '0',
    times.output,
  ]
}

// Waits until the preview server answers, or gives up after 30 seconds.
async function waitForServer(url: string): Promise<void> {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    const ok = await fetch(url).then((response) => response.ok, () => false)
    if (ok) return
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`The preview server at ${url} did not start`)
}

// Plays the first day's moth fight from the title to its bug report; returns when the fight appeared, so the clip starts there.
async function playMothFight(page: Page, url: string): Promise<number> {
  await page.goto(url)
  await page.getByRole('button', { name: 'Start your first day' }).click()
  await page.locator('.room[data-state="next"]').click()
  await page.locator('.arena canvas').waitFor()
  const fightStarted = Date.now()
  const report = page.getByRole('heading', { level: 2, name: 'What it did' })
  for (let turn = 1; turn <= 12 && !(await report.isVisible()); turn++) {
    for (const code of ['break', 'print', 'print', 'print', 'squash']) {
      const card = page.getByRole('group', { name: 'Your hand' }).locator('button[data-playable="true"]').filter({ has: page.locator(`.card-code:text-matches("^${code}")`) })
      if ((await card.count()) > 0) {
        await card.first().click()
        await page.waitForTimeout(400)
      }
    }
    await page.getByRole('button', { name: 'End turn' }).click()
    await page.locator('.fight-bug').getByText(`Turn ${turn + 1}`, { exact: true }).or(report).first().waitFor({ timeout: 20_000 })
  }
  await page.waitForTimeout(1_500)
  return fightStarted
}

// Checks the editor holds exactly the intended lines, so a recording never shows code that was typed wrong.
async function expectEditorLines(page: Page, want: readonly string[]): Promise<void> {
  const got = await page.locator('.cm-line').allTextContents()
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`The editor holds ${JSON.stringify(got)}, not ${JSON.stringify(want)}`)
}

// Plays the Beginner Ghost round: steps the senior dev's walkthrough to Got it, types a first try that misses one test, asks the Duck, retypes the line it points to and runs the fix until every test passes. Returns when the clip should start, with the walkthrough in view and Python booted.
async function playTypedRound(page: Page, url: string): Promise<number> {
  const { walkthroughPanel } = await import('../tests/e2e/support/walkthrough.ts')
  const { selectAllCode } = await import('../tests/e2e/support/play.ts')
  await page.goto(new URL(TYPED_PATH, url).href)
  await page.getByRole('heading', { level: 1, name: 'Dangling File Ghost' }).waitFor({ timeout: 20_000 })
  const panel = walkthroughPanel(page)
  await panel.waitFor()
  await page.locator('.cm-editor').waitFor()
  await page.getByText('Booting up the interpreter...', { exact: true }).waitFor({ state: 'detached', ...PYTHON_WAIT })
  const started = Date.now()
  await page.waitForTimeout(1_200)

  const next = panel.getByRole('button', { name: 'Next', exact: true })
  while ((await next.count()) > 0) {
    await next.click()
    await page.waitForTimeout(1_100)
  }
  await panel.getByRole('button', { name: 'Got it', exact: true }).click()
  await panel.waitFor({ state: 'detached' })
  await page.waitForTimeout(600)

  await page.locator('.cm-content').click()
  await selectAllCode(page)
  await page.keyboard.type(FIRST_TRY, { delay: KEY_DELAY })
  await expectEditorLines(page, FIRST_TRY_LINES)
  await page.waitForTimeout(500)
  const run = page.getByRole('button', { name: 'Run code' })
  await run.click()
  const ask = page.getByRole('button', { name: 'Ask the duck' })
  await ask.waitFor(PYTHON_WAIT)
  await page.getByRole('list', { name: 'Tests' }).getByText('Passed', { exact: true }).first().waitFor(PYTHON_WAIT)
  await page.waitForTimeout(1_500)

  await ask.click()
  const note = page.getByRole('complementary', { name: "The duck's note" })
  await note.waitFor({ timeout: 20_000 })
  await note.locator('.duck-known').waitFor()
  await page.waitForTimeout(2_500)

  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.type(FIX_LINE, { delay: KEY_DELAY })
  await expectEditorLines(page, FIX_LINES)
  await page.waitForTimeout(500)
  await run.click()
  await page.getByRole('button', { name: 'Continue' }).waitFor(PYTHON_WAIT)
  if ((await ask.count()) > 0) throw new Error('The fix did not pass every test')
  await page.waitForTimeout(2_000)
  return started
}

// Builds the test-mode bundle into a fresh temporary folder and returns that folder.
function buildTestBundle(root: string): string {
  const outDir = mkdtempSync(join(tmpdir(), 'debug-dungeon-test-build-'))
  const result = spawnSync('npx', ['vite', 'build', '--mode', 'test', '--outDir', outDir, '--emptyOutDir'], { cwd: root, stdio: 'inherit' })
  if (result.status !== 0) throw new Error('The test-mode build failed')
  return outDir
}

// Records the clip the arguments pick and writes its GIF into docs/media.
async function main(): Promise<void> {
  const clip = clipFor(process.argv.slice(2))
  const settings = CLIPS[clip]
  const { chromium } = await import('@playwright/test')
  const root = fileURLToPath(new URL('..', import.meta.url))
  const url = `http://localhost:${PORT}/`
  const testBuild = clip === 'typed' ? buildTestBundle(root) : null
  const previewArgs = ['vite', 'preview', '--port', String(PORT), '--strictPort', ...(testBuild === null ? [] : ['--outDir', testBuild])]
  const server = spawn('npx', previewArgs, { cwd: root, stdio: 'ignore' })
  const videos = mkdtempSync(join(tmpdir(), 'debug-dungeon-demo-'))
  try {
    await waitForServer(url)
    const browser = await chromium.launch()
    const context = await browser.newContext({ viewport: VIEWPORT, recordVideo: { dir: videos, size: VIEWPORT } })
    const recordingStarted = Date.now()
    const page = await context.newPage()
    const started = clip === 'typed' ? await playTypedRound(page, url) : await playMothFight(page, url)
    const clipMs = Date.now() - started
    await context.close()
    await browser.close()
    const recording = join(videos, readdirSync(videos).find((name) => name.endsWith('.webm')) ?? '')
    mkdirSync(join(root, 'docs', 'media'), { recursive: true })
    const output = join(root, settings.output)
    const result = spawnSync('ffmpeg', gifArgs({ input: recording, output, startMs: started - recordingStarted, fightMs: clipMs, seconds: settings.seconds }), { stdio: 'inherit' })
    if (result.error) throw new Error(`ffmpeg could not start (${result.error.message}); install ffmpeg and run this again`)
    if (result.status !== 0) throw new Error('ffmpeg could not make the GIF')
    const bytes = statSync(output).size
    console.log(`Wrote ${settings.output}: ${(bytes / 1024 / 1024).toFixed(2)} MB, ${(clipMs / 1000).toFixed(1)} s recorded at ${speedFor(clipMs, settings.seconds)}x`)
    if (bytes > settings.maxBytes) throw new Error(`${settings.output} is over 3 MB; lower FPS or WIDTH`)
  } finally {
    server.kill()
    rmSync(videos, { recursive: true, force: true })
    if (testBuild !== null) rmSync(testBuild, { recursive: true, force: true })
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
