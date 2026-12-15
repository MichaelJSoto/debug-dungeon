/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Records the README demo clip: the first day's moth fight, from the title to the bug report, as a GIF in docs/media/demo.gif.
 * Decision: Plays the production build (served by vite preview with the site's headers) in Chromium in a 1200 by 750 window, so the whole fight fits without scrolling, then scales it to 800 px wide, the way a player would with clicks and the turn playback left on, so the clip shows the game as it ships. ffmpeg then cuts the clip to start when the fight appears, speeds it up only as much as needed to fit in 12 seconds, builds a 64 color palette from what changes between frames and redraws only the changed area of each frame, which keeps the clip under 3 MB, and drops all metadata. Run with npm run record:demo where Playwright's Chromium and ffmpeg are installed.
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The longest the README clip may run, in seconds. */
export const CLIP_SECONDS = 12
/** The clip's width in pixels; the height follows the page's shape. */
const WIDTH = 800
/** The browser window the fight is recorded in: wide enough for the desktop layout with no scrolling. */
const VIEWPORT = { width: 1200, height: 750 }
/** Frames per second in the GIF: smooth enough for card plays, small enough for the README. */
const FPS = 10
/** The largest GIF the README should carry, in bytes. */
const MAX_BYTES = 3 * 1024 * 1024
/** Where vite preview serves the build while recording. */
const PORT = 4174

/** What the GIF step needs: the recording, where to write the clip, and when the fight starts and how long it runs. */
export interface ClipTimes {
  input: string
  output: string
  startMs: number
  fightMs: number
}

// Returns how much faster the fight must play to fit in the clip, never slower than normal speed.
export function speedFor(fightMs: number): number {
  return Math.max(1, Math.ceil((fightMs / 1000 / CLIP_SECONDS) * 10) / 10)
}

// Returns the ffmpeg arguments that cut, speed up, scale and palette the recording into a GIF with no metadata.
export function gifArgs(times: ClipTimes): string[] {
  const speed = speedFor(times.fightMs)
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

// Records the moth fight and writes docs/media/demo.gif.
async function main(): Promise<void> {
  const { chromium } = await import('@playwright/test')
  const root = fileURLToPath(new URL('..', import.meta.url))
  const url = `http://localhost:${PORT}/`
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' })
  const videos = mkdtempSync(join(tmpdir(), 'debug-dungeon-demo-'))
  try {
    await waitForServer(url)
    const browser = await chromium.launch()
    const context = await browser.newContext({ viewport: VIEWPORT, recordVideo: { dir: videos, size: VIEWPORT } })
    const recordingStarted = Date.now()
    const page = await context.newPage()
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
    const fightMs = Date.now() - fightStarted
    await context.close()
    await browser.close()
    const recording = join(videos, readdirSync(videos).find((name) => name.endsWith('.webm')) ?? '')
    mkdirSync(join(root, 'docs', 'media'), { recursive: true })
    const output = join(root, 'docs', 'media', 'demo.gif')
    const result = spawnSync('ffmpeg', gifArgs({ input: recording, output, startMs: fightStarted - recordingStarted, fightMs }), { stdio: 'inherit' })
    if (result.error) throw new Error(`ffmpeg could not start (${result.error.message}); install ffmpeg and run this again`)
    if (result.status !== 0) throw new Error('ffmpeg could not make the GIF')
    const bytes = statSync(output).size
    console.log(`Wrote docs/media/demo.gif: ${(bytes / 1024 / 1024).toFixed(2)} MB, fight ${(fightMs / 1000).toFixed(1)} s at ${speedFor(fightMs)}x`)
    if (bytes > MAX_BYTES) throw new Error('The demo GIF is over 3 MB; lower FPS or WIDTH')
  } finally {
    server.kill()
    rmSync(videos, { recursive: true, force: true })
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
