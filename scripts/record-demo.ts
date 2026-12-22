/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.6
 * Intent: Records the README demo clips as GIFs in docs/media: by default the first day's moth fight, from the title to the bug report (demo.gif), and with the typed argument a Beginner typed round on the Dangling File Ghost, from the senior dev's walkthrough to the passing tests (demo-typed.gif).
 * Decision: Plays the production build (served by vite preview with the site's headers) in Chromium in a 1200 by 750 window, so the whole fight fits without scrolling, then scales it to 800 px wide, the way a player would with clicks and the turn playback left on, so the clip shows the game as it ships. ffmpeg then cuts the clip to start when the fight appears, speeds it up only as much as needed to fit in 12 seconds, builds a 64 color palette from what changes between frames and redraws only the changed area of each frame, which keeps the clip under 3 MB, and drops all metadata. Run with npm run record:demo where Playwright's Chromium and ffmpeg are installed. Version 1.1 (stage 6, Task 12): npm run record:demo -- typed records a second clip, kept beside the first, of at most 15 seconds (TYPED_CLIP_SECONDS) with the same width, palette, metadata strip and 3 MB check; any other argument, or none, records the moth fight exactly as before, from the production build. The typed clip needs a run standing in a typed round with a Rubber Duck to ask, which only a test build can open, so it builds its own test-mode bundle into a temporary folder (vite build --mode test) and serves that with vite preview. That bundle is the production bundle plus the test pages and the test start, which players never get, so the round on screen is the one players play; this is the one place the clip departs from "production build". A seeded run started through the address (src/app/testStart.ts) starts with no ducks, and ducks come only from a shop, so the clip opens the round on the between rooms test page instead, with the same address the browser checks use for the Beginner Ghost round (a seeded Beginner run whose save has Basics, Decisions and Loops proved, so the walkthrough that opens is the round's own) plus one duck. The Ghost is a floor 3 bug and the typed screen shows no floor number, so the round looks exactly as it does on floor 3. The answers are typed key by key at a steady pace: a first try that counts newlines, which a player would write and which misses the one test whose file has no newline at its end, then the fix the Duck points to (Version 1.2 changes it, below). The editor indents a new line itself, so the lines are typed with no leading spaces, and the editor's lines are checked against the intended code after each answer, so a recording never shows code typed wrong. The browser waits off camera until Python has booted, and the clip starts with the walkthrough in view. Version 1.2 (stage 6, Task 12 fix round 1): Michael records on Windows, where Node can't start npx without a shell, so the typed clip's test build and both clips' previews start vite through node itself with the repo's own vite.js, and a build that can't start says why (the production build is still made by the npm script, which runs in a shell). One speed for the whole typed clip left each walkthrough step on screen for well under a second, too quick to read, so the typed clip is now cut from beats the script marks as it plays: reading beats (each walkthrough step, held about 1.8 seconds in the browser, the Duck's note, held about 3 seconds, and a short look at the passing list at the end) play at normal speed, and action beats (typing, waiting for a run, the tests ticking in, the gaps between) share the smallest speed-up that fits the clip in 15 seconds. If reading would take more than three quarters of the clip, every reading beat is cut back in step, so the action between is never a blur and the clip never runs over. The moth clip keeps one speed and its exact ffmpeg arguments. Keys go in 50 ms apart, which still reads as typing once sped up. The fix now follows the Duck's note: the last line becomes lines = f.readlines() and then return len(lines), which counts the lines themselves as the note says, in two steps the way a player might, not the reference's one line. The fix's run waits for Continue or a failed test, whichever comes first, and stops with the failed row's words if the fix missed. The round also opens with 31 HP and 118 Bug Bounty, numbers a Beginner might have by floor 3, in place of the test page's floor 1 defaults. Version 1.3 (stage 6, Task 12 fix round 2): if a recording stops partway, the browser is closed before the temporary folders are removed, and a folder that still can't be removed only prints a warning, since Windows keeps an open video file locked and the removal's error would otherwise hide the real reason the recording stopped. Version 1.4 (stage 6): a video starts later than the page it records, by 0.1 to 2.5 seconds when measured on Windows and by a different amount each time, but by the same amount all through one recording. The first typed clip was cut 2 seconds late that way and lost the walkthrough's first step. So once the page is ready, and off camera, the recorder fills it with one color for a moment, finds that flash in the video and moves every cut of either clip by the difference; a video with no flash in it stops the recording with a message. The missed run's tests are a reading beat too, held about 1.2 seconds, so three passes and a miss can be read. The moth clip finds its cards with the browser tests' own playable: stage 6 draws a card's code in pieces, which the recorder's own finder never matched, so it ended every turn without playing a card. A moth still standing at the end now stops the recording with a message. Version 1.5 (stage 7): the booting note's new words. Version 1.6 (stage 7): each clip builds only the bundle it records, so the typed clip no longer waits for a production build it never shows, and a failed test build takes its temporary folder with it.
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Browser, Page } from '@playwright/test'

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
const TYPED_PATH = '/tests/e2e/between.html?screen=typed&bug=danglingFileGhost&difficulty=beginner&proved=1,2,3&ducks=1&hp=31&bounty=118'
/** The milliseconds between keys as the answers are typed: a steady typist, still human once the action is sped up. */
const KEY_DELAY = 50
/** How long each walkthrough step stays on screen, in real time, so it can be read in the clip. */
const STEP_HOLD = 1_800
/** How long the Duck's note stays on screen, in real time, so it can be read in the clip. */
const NOTE_HOLD = 3_000
/** How long the missed run's tests stay on screen, in real time, so three passes and a miss can be read in the clip. */
const MISS_HOLD = 1_200
/** How long the passing list stays on screen at the end of the clip. */
const PASS_HOLD = 1_200
/** The largest share of the typed clip reading beats may take; past it they are cut back in step. */
const READING_SHARE = 0.75
/** Room left under the typed clip's length for frames ffmpeg rounds up when it cuts and joins beats. */
const SEGMENT_MARGIN_MS = 500
/** The color the recorder flashes to line the video up with its own clock: one the game never draws. */
const SYNC_COLOR = '#ff00ff'
/** How long the sync flash stays up, in ms, and how long the page then has to draw itself again before the clip starts. */
const SYNC_HOLD = 300
/** Frames per second in the recording, which is how finely the sync flash can be placed. */
const VIDEO_FPS = 25
/** The repo's own vite, started through node itself, since Windows can't start npx without a shell. */
const VITE = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))
/** How long Python may take to boot or run on a slow laptop. */
const PYTHON_WAIT = { timeout: 90_000 }

/** The first answer as typed, with no leading spaces since the editor indents each new line itself: it counts newlines, so a file with no newline at its end comes up one line short. */
const FIRST_TRY = 'def count_lines(path):\nwith open(path) as f:\nreturn f.read().count("\\n")'
/** The editor's lines once the first answer is in. */
const FIRST_TRY_LINES = ['def count_lines(path):', '    with open(path) as f:', '        return f.read().count("\\n")']
/** The last line as retyped after the Duck's note, which says to count the lines with f.readlines(): a player's two steps, so the last line counts with or without a newline. The editor keeps the second line inside the with block. */
const FIX = 'lines = f.readlines()\nreturn len(lines)'
/** The editor's lines once the fix is in. */
const FIX_LINES = ['def count_lines(path):', '    with open(path) as f:', '        lines = f.readlines()', '        return len(lines)']

/** What the GIF step needs: the recording, where to write the clip, when the recorded part starts, how long it runs and the clip's longest length in seconds (the moth clip's when left out). */
export interface ClipTimes {
  input: string
  output: string
  startMs: number
  fightMs: number
  seconds?: number
}

/** A stretch of the typed recording, in ms since the recording started: reading plays at normal speed, action is sped up. */
export interface Beat {
  start: number
  end: number
  kind: 'reading' | 'action'
}

/** How the typed clip is cut: the shared speed-up for action, and each beat with the length it keeps in the clip. */
export interface SegmentPlan {
  factor: number
  segments: (Beat & { outMs: number })[]
  totalMs: number
}

// Returns how to run vite through node itself: the command is node and the first argument the repo's vite.js.
export function viteCommand(args: readonly string[]): { command: string; args: string[] } {
  return { command: process.execPath, args: [VITE, ...args] }
}

// Plans the typed clip: reading beats keep their length (cut back in step if they would take more than READING_SHARE of the clip), and action beats share the smallest speed-up, to a tenth, that fits the whole clip in the given seconds.
export function typedPlan(beats: readonly Beat[], seconds: number): SegmentPlan {
  const kept = beats.filter((b) => b.end > b.start)
  const budget = seconds * 1000 - SEGMENT_MARGIN_MS
  const reading = kept.filter((b) => b.kind === 'reading').reduce((sum, b) => sum + b.end - b.start, 0)
  const action = kept.filter((b) => b.kind === 'action').reduce((sum, b) => sum + b.end - b.start, 0)
  const scale = reading > budget * READING_SHARE ? (budget * READING_SHARE) / reading : 1
  const room = budget - reading * scale
  const factor = action <= room ? 1 : Math.ceil((action / room) * 10) / 10
  const segments = kept.map((b) => {
    if (b.kind === 'action') return { ...b, outMs: (b.end - b.start) / factor }
    const outMs = (b.end - b.start) * scale
    return { ...b, end: b.start + outMs, outMs }
  })
  return { factor, segments, totalMs: segments.reduce((sum, s) => sum + s.outMs, 0) }
}

// Returns the ffmpeg arguments that cut the typed recording into its beats, play reading at normal speed and action at the plan's speed-up, join them, then scale and palette the result into a GIF with no metadata.
export function segmentGifArgs(clip: { input: string; output: string; beats: readonly Beat[]; seconds: number }): string[] {
  const { factor, segments } = typedPlan(clip.beats, clip.seconds)
  const n = segments.length
  const split = `[0:v]setpts=PTS-STARTPTS,split=${n}${segments.map((_, i) => `[s${i}]`).join('')};`
  const cuts = segments
    .map((s, i) => `[s${i}]trim=start=${s.start / 1000}:end=${s.end / 1000},setpts=PTS-STARTPTS${s.kind === 'action' && factor !== 1 ? `,setpts=PTS/${factor}` : ''}[v${i}];`)
    .join('')
  const joined = `${segments.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0,fps=${FPS},scale=${WIDTH}:-1:flags=lanczos,split[a][b];`
  const palette = '[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle'
  return ['-y', '-i', clip.input, '-filter_complex', split + cuts + joined + palette, '-map_metadata', '-1', '-loop', '0', clip.output]
}

// Returns the ffmpeg arguments that print the recording as one averaged red, green and blue pixel for each frame.
export function syncArgs(input: string): string[] {
  return ['-v', 'error', '-i', input, '-vf', `fps=${VIDEO_FPS},scale=1:1,format=rgb24`, '-f', 'rawvideo', '-']
}

// Finds when the sync flash first fills the video, in ms, from one pixel a frame; a video never keeps a color exactly, so near enough counts.
export function flashTime(pixels: Uint8Array): number {
  for (let i = 0; i + 2 < pixels.length; i += 3) {
    if (pixels[i] > 200 && pixels[i + 1] < 60 && pixels[i + 2] > 200) return ((i / 3) * 1000) / VIDEO_FPS
  }
  throw new Error('The sync flash is not in the video, so nothing says where to cut the clip; run this again')
}

// Moves every beat back by how late the video started, so each cut lands on the frames it names.
export function shiftBeats(beats: readonly Beat[], lateMs: number): Beat[] {
  return beats.map((b) => ({ ...b, start: b.start - lateMs, end: b.end - lateMs }))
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

// Fills the page with the sync color for a moment and returns when it showed, by this script's clock.
async function flashPage(page: Page): Promise<number> {
  const at = await page.evaluate(
    (color) =>
      new Promise<number>((resolve) => {
        const flash = document.createElement('div')
        flash.id = 'sync-flash'
        Object.assign(flash.style, { position: 'fixed', inset: '0', background: color, zIndex: '2147483647' })
        document.body.append(flash)
        requestAnimationFrame(() => resolve(Date.now()))
      }),
    SYNC_COLOR,
  )
  await page.waitForTimeout(SYNC_HOLD)
  await page.evaluate(() => document.getElementById('sync-flash')?.remove())
  await page.waitForTimeout(SYNC_HOLD)
  return at
}

// Plays the first day's moth fight from the title to its bug report; returns when the fight appeared, so the clip starts there.
async function playMothFight(page: Page, url: string, sync: () => Promise<void>): Promise<number> {
  const { playable } = await import('../tests/e2e/support/play.ts')
  await page.goto(url)
  const start = page.getByRole('button', { name: 'Start your first day' })
  await start.waitFor()
  await sync()
  await start.click()
  await page.locator('.room[data-state="next"]').click()
  await page.locator('.arena canvas').waitFor()
  const fightStarted = Date.now()
  const report = page.getByRole('heading', { level: 2, name: 'What it did' })
  for (let turn = 1; turn <= 12 && !(await report.isVisible()); turn++) {
    for (const code of ['break', 'print', 'print', 'print', 'squash']) {
      const card = await playable(page, code)
      if (card !== null) {
        await card.click()
        await page.waitForTimeout(400)
      }
    }
    await page.getByRole('button', { name: 'End turn' }).click()
    await page.locator('.fight-bug').getByText(`Turn ${turn + 1}`, { exact: true }).or(report).first().waitFor({ timeout: 20_000 })
  }
  if (!(await report.isVisible())) throw new Error('The moth was never beaten, so there is no fight worth showing')
  await page.waitForTimeout(1_500)
  return fightStarted
}

// Checks the editor holds exactly the intended lines, so a recording never shows code that was typed wrong.
async function expectEditorLines(page: Page, want: readonly string[]): Promise<void> {
  const got = await page.locator('.cm-line').allTextContents()
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`The editor holds ${JSON.stringify(got)}, not ${JSON.stringify(want)}`)
}

// Starts marking beats: each mark ends the beat before it and starts a new one of the kind given, timed in ms since the recording started; done ends the last beat.
function beatMarker(recordingStarted: number): { mark: (kind: Beat['kind']) => void; done: () => Beat[] } {
  const beats: Beat[] = []
  let open: { start: number; kind: Beat['kind'] } | null = null
  const close = (at: number) => {
    if (open !== null) beats.push({ start: open.start, end: at, kind: open.kind })
  }
  return {
    mark(kind) {
      const at = Date.now() - recordingStarted
      close(at)
      open = { start: at, kind }
    },
    done() {
      close(Date.now() - recordingStarted)
      open = null
      return beats
    },
  }
}

// Plays the Beginner Ghost round: steps the senior dev's walkthrough to Got it, types a first try that misses one test, asks the Duck, retypes the line it points to and runs the fix until every test passes. Returns the clip's beats, starting with the walkthrough in view and Python booted: each walkthrough step, the missed run's tests, the Duck's note and the passing list are reading beats held long enough to read, everything between is action.
async function playTypedRound(page: Page, url: string, recordingStarted: number, sync: () => Promise<void>): Promise<Beat[]> {
  const { walkthroughPanel } = await import('../tests/e2e/support/walkthrough.ts')
  const { selectAllCode } = await import('../tests/e2e/support/play.ts')
  const beats = beatMarker(recordingStarted)
  await page.goto(new URL(TYPED_PATH, url).href)
  await page.getByRole('heading', { level: 1, name: 'Dangling File Ghost' }).waitFor({ timeout: 20_000 })
  const panel = walkthroughPanel(page)
  await panel.waitFor()
  await page.locator('.cm-editor').waitFor()
  await page.getByText('Starting Python...', { exact: true }).waitFor({ state: 'detached', ...PYTHON_WAIT })
  await sync()

  const next = panel.getByRole('button', { name: 'Next', exact: true })
  for (;;) {
    beats.mark('reading')
    await page.waitForTimeout(STEP_HOLD)
    if ((await next.count()) === 0) break
    await next.click()
  }
  beats.mark('action')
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
  const tests = page.getByRole('list', { name: 'Tests' })
  await tests.getByText('Passed', { exact: true }).first().waitFor(PYTHON_WAIT)
  beats.mark('reading')
  await page.waitForTimeout(MISS_HOLD)
  beats.mark('action')

  await ask.click()
  const note = page.getByRole('complementary', { name: "The duck's note" })
  await note.waitFor({ timeout: 20_000 })
  await note.locator('.duck-known').waitFor()
  beats.mark('reading')
  await page.waitForTimeout(NOTE_HOLD)
  beats.mark('action')

  // Shift+Home from the end of the last line selects its text up to its indent, so the fix is typed with no leading spaces and the editor keeps the indent; Enter indents the next line to match (checked below).
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.type(FIX, { delay: KEY_DELAY })
  await expectEditorLines(page, FIX_LINES)
  await page.waitForTimeout(500)
  await run.click()
  // The note goes as the run starts, and the last run's list stays until the new one starts to tick in, so wait for this run to come back before reading the list.
  await note.waitFor({ state: 'detached' })
  await page.getByText('Running your code...', { exact: true }).waitFor({ state: 'detached', ...PYTHON_WAIT })
  const passed = page.getByRole('button', { name: 'Continue' })
  const missed = tests.locator('.test-row[data-passed="false"]')
  await passed.or(missed).first().waitFor(PYTHON_WAIT)
  if ((await missed.count()) > 0) throw new Error(`The fix did not pass: ${(await missed.first().innerText()).replace(/\s+/g, ' ').trim()}`)
  beats.mark('reading')
  await page.waitForTimeout(PASS_HOLD)
  return beats.done()
}

// Removes a temporary folder, or, if Windows still holds a file in it, prints where it is instead of hiding the error that stopped the recording.
function removeQuietly(folder: string): void {
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
  } catch (error) {
    console.warn(`Could not remove the temporary folder ${folder} (${(error as Error).message}); delete it by hand`)
  }
}

/** Runs vite to the end with the given arguments and says how it went. */
export type RunVite = (args: readonly string[]) => { status: number | null; error?: Error }

// Builds the one bundle a clip records: the moth fight the site as it ships, into dist (returns null), and the typed round a test-mode bundle in a fresh temporary folder (returns that folder), which a failed build takes with it.
export function buildFor(clip: ClipName, run: RunVite): string | null {
  const outDir = clip === 'typed' ? mkdtempSync(join(tmpdir(), 'debug-dungeon-test-build-')) : null
  const result = run(outDir === null ? ['build'] : ['build', '--mode', 'test', '--outDir', outDir, '--emptyOutDir'])
  if (!result.error && result.status === 0) return outDir
  if (outDir !== null) removeQuietly(outDir)
  throw new Error(`The build failed${result.error ? ` (${result.error.message})` : ''}`)
}

// Records the clip the arguments pick and writes its GIF into docs/media.
async function main(): Promise<void> {
  const clip = clipFor(process.argv.slice(2))
  const settings = CLIPS[clip]
  const { chromium } = await import('@playwright/test')
  const root = fileURLToPath(new URL('..', import.meta.url))
  const url = `http://localhost:${PORT}/`
  const testBuild = buildFor(clip, (args) => {
    const vite = viteCommand(args)
    return spawnSync(vite.command, vite.args, { cwd: root, stdio: 'inherit' })
  })
  const preview = viteCommand(['preview', '--port', String(PORT), '--strictPort', ...(testBuild === null ? [] : ['--outDir', testBuild])])
  const server = spawn(preview.command, preview.args, { cwd: root, stdio: 'ignore' })
  const videos = mkdtempSync(join(tmpdir(), 'debug-dungeon-demo-'))
  let browser: Browser | null = null
  try {
    await waitForServer(url)
    browser = await chromium.launch()
    const context = await browser.newContext({ viewport: VIEWPORT, recordVideo: { dir: videos, size: VIEWPORT } })
    const page = await context.newPage()
    const recordingStarted = Date.now()
    let flashedAt = 0
    // Flashes the page once, off camera, and remembers when.
    const sync = async () => {
      flashedAt = await flashPage(page)
    }
    const beats = clip === 'typed' ? await playTypedRound(page, url, recordingStarted, sync) : null
    const started = beats === null ? await playMothFight(page, url, sync) : 0
    const clipMs = Date.now() - started
    await context.close()
    await browser.close()
    browser = null
    const recording = join(videos, readdirSync(videos).find((name) => name.endsWith('.webm')) ?? '')
    const pixels = spawnSync('ffmpeg', syncArgs(recording), { maxBuffer: 64 * 1024 * 1024 })
    if (pixels.error) throw new Error(`ffmpeg could not start (${pixels.error.message}); install ffmpeg and run this again`)
    const lateMs = flashedAt - recordingStarted - flashTime(pixels.stdout)
    mkdirSync(join(root, 'docs', 'media'), { recursive: true })
    const output = join(root, settings.output)
    const args =
      beats === null
        ? gifArgs({ input: recording, output, startMs: started - recordingStarted - lateMs, fightMs: clipMs, seconds: settings.seconds })
        : segmentGifArgs({ input: recording, output, beats: shiftBeats(beats, lateMs), seconds: settings.seconds })
    const result = spawnSync('ffmpeg', args, { stdio: 'inherit' })
    if (result.status !== 0) throw new Error('ffmpeg could not make the GIF')
    const bytes = statSync(output).size
    if (beats === null) {
      console.log(`Wrote ${settings.output}: ${(bytes / 1024 / 1024).toFixed(2)} MB, ${(clipMs / 1000).toFixed(1)} s recorded at ${speedFor(clipMs, settings.seconds)}x`)
    } else {
      const plan = typedPlan(beats, settings.seconds)
      console.log(`Wrote ${settings.output}: ${(bytes / 1024 / 1024).toFixed(2)} MB, ${(plan.totalMs / 1000).toFixed(1)} s long, ${beats.length} beats, action at ${plan.factor}x`)
    }
    if (bytes > settings.maxBytes) throw new Error(`${settings.output} is over 3 MB; lower FPS or WIDTH`)
  } finally {
    await browser?.close().catch(() => undefined)
    server.kill()
    removeQuietly(videos)
    if (testBuild !== null) removeQuietly(testBuild)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
