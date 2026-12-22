/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.6
 * Intent: Checks the demo recorder turns the recorded fight into a README clip of at most 12 seconds, 800 px wide, with no metadata, and that the clip in docs/media is that clip.
 * Decision: Only the clip settings are tested here; the recording itself needs a browser, so it runs where Playwright's browsers are installed. Version 1.2 (stage 6, Task 12): the recorder has a second clip, a typed round, picked by the typed argument; it is held to 15 seconds and the same 3 MB, the moth clip's ffmpeg arguments are checked to be exactly what they were, and the typed clip's GIF gets the same width, size and metadata check as soon as it is in docs/media. Version 1.3 (stage 6, Task 12 fix round 1): the typed clip is cut from beats, each marked reading or action; reading beats are checked to play at normal speed and action beats to share the smallest speed-up that fits the clip in 15 seconds, with reading cut back in step only when it would crowd out the action. Vite is checked to start through node itself, never through npx, which Windows can't start without a shell. The typed clip's GIF check shows as skipped, not passed, until that GIF has been recorded. Version 1.4 (stage 6, Task 12 fix round 2): only the typed clip's check may skip; the moth clip is in the repo already, so a missing demo.gif fails. Version 1.5 (stage 6): a video starts later than the page it records, by a different amount each time, so the recorder flashes one color off camera and finds it in the video. The flash is found at the right moment, a video without one is refused, and the cuts move by exactly the difference. Version 1.6 (stage 7): each clip builds only its own bundle, checked with a stand-in for vite, and a failed test build leaves no folder behind.
 */
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { expect, test } from 'vitest'
import { fileURLToPath } from 'node:url'
import { buildFor, CLIP_SECONDS, CLIPS, clipFor, flashTime, gifArgs, segmentGifArgs, shiftBeats, speedFor, TYPED_CLIP_SECONDS, typedPlan, viteCommand } from '../../scripts/record-demo.ts'
import type { Beat } from '../../scripts/record-demo.ts'

// Checks a fight that already fits in the clip plays at normal speed.
test('a short fight plays at normal speed', () => {
  expect(speedFor(9_000)).toBe(1)
})

// Checks a long fight is sped up just enough to fit in the clip.
test('a long fight is sped up to fit in 12 seconds', () => {
  expect(CLIP_SECONDS).toBe(12)
  expect(speedFor(24_000)).toBe(2)
})

// Checks the ffmpeg arguments start at the fight, cap the length, scale to 800 px and drop metadata.
test('the clip starts at the fight, is at most 12 seconds, 800 px wide and has no metadata', () => {
  const args = gifArgs({ input: 'in.webm', output: 'out.gif', startMs: 3_500, fightMs: 24_000 })
  expect(args.slice(args.indexOf('-ss'), args.indexOf('-ss') + 2)).toEqual(['-ss', '3.5'])
  expect(args.slice(args.indexOf('-t'), args.indexOf('-t') + 2)).toEqual(['-t', '24'])
  const filter = args[args.indexOf('-filter_complex') + 1]
  expect(filter).toContain('setpts=PTS/2')
  expect(filter).toContain('scale=800:-1')
  expect(filter).toContain('palettegen')
  expect(args.slice(args.indexOf('-map_metadata'), args.indexOf('-map_metadata') + 2)).toEqual(['-map_metadata', '-1'])
  expect(args.at(-1)).toBe('out.gif')
})

// Checks the moth clip's ffmpeg arguments are exactly what they were before the typed clip came, whether or not its length is passed.
test("the moth clip's ffmpeg arguments are unchanged", () => {
  const times = { input: 'in.webm', output: 'out.gif', startMs: 3_500, fightMs: 24_000 }
  const filter =
    '[0:v]setpts=PTS/2,fps=10,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle'
  const want = ['-y', '-ss', '3.5', '-t', '24', '-i', 'in.webm', '-filter_complex', filter, '-map_metadata', '-1', '-loop', '0', 'out.gif']
  expect(gifArgs(times)).toEqual(want)
  expect(gifArgs({ ...times, seconds: CLIPS.moth.seconds })).toEqual(want)
  expect(CLIPS.moth).toEqual({ seconds: 12, output: 'docs/media/demo.gif', maxBytes: 3 * 1024 * 1024 })
})

// Checks the typed clip is held to 15 seconds and 3 MB and written beside the moth clip.
test('the typed clip is at most 15 seconds and 3 MB', () => {
  expect(TYPED_CLIP_SECONDS).toBe(15)
  expect(CLIPS.typed).toEqual({ seconds: 15, output: 'docs/media/demo-typed.gif', maxBytes: 3 * 1024 * 1024 })
  expect(speedFor(12_000, CLIPS.typed.seconds)).toBe(1)
  expect(speedFor(45_000, CLIPS.typed.seconds)).toBe(3)
  for (const ms of [15_001, 22_000, 31_000, 47_300, 90_000]) expect(ms / 1000 / speedFor(ms, CLIPS.typed.seconds)).toBeLessThanOrEqual(15)
})

// Checks the typed clip's ffmpeg arguments speed a 45 second recording up to 15 seconds, at 800 px with no metadata.
test("the typed clip's ffmpeg arguments fit it in 15 seconds", () => {
  const args = gifArgs({ input: 'typed.webm', output: 'typed.gif', startMs: 6_000, fightMs: 45_000, seconds: CLIPS.typed.seconds })
  expect(args.slice(args.indexOf('-ss'), args.indexOf('-ss') + 2)).toEqual(['-ss', '6'])
  expect(args.slice(args.indexOf('-t'), args.indexOf('-t') + 2)).toEqual(['-t', '45'])
  const filter = args[args.indexOf('-filter_complex') + 1]
  expect(filter).toContain('setpts=PTS/3,')
  expect(filter).toContain('scale=800:-1')
  expect(args.slice(args.indexOf('-map_metadata'), args.indexOf('-map_metadata') + 2)).toEqual(['-map_metadata', '-1'])
  expect(args.at(-1)).toBe('typed.gif')
})

// Checks the typed argument picks the typed clip and anything else, or nothing, keeps the moth fight.
test('the typed argument picks the typed clip; anything else keeps the moth fight', () => {
  expect(clipFor(['typed'])).toBe('typed')
  expect(clipFor([])).toBe('moth')
  expect(clipFor(['moth'])).toBe('moth')
  expect(clipFor(['Typed'])).toBe('moth')
  expect(clipFor(['--typed'])).toBe('moth')
})

// Checks each clip builds only what it records: the moth fight the site as it ships, the typed round a test bundle in a temporary folder of its own, with no production build before it.
test('each clip builds only the bundle it records', () => {
  const builds: string[][] = []
  // Stands in for vite and keeps what it was asked to build.
  const run = (args: readonly string[]) => {
    builds.push([...args])
    return { status: 0 }
  }
  expect(buildFor('moth', run)).toBeNull()
  expect(builds).toEqual([['build']])
  const folder = buildFor('typed', run)!
  try {
    expect(existsSync(folder)).toBe(true)
    expect(builds.slice(1)).toEqual([['build', '--mode', 'test', '--outDir', folder, '--emptyOutDir']])
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }
  expect(scripts['record:demo']).toBe('node scripts/record-demo.ts')
})

// Checks a test build that fails stops the recording and takes its temporary folder with it.
test('a failed test build leaves no temporary folder behind', () => {
  let folder = ''
  // Stands in for a vite build that fails.
  const run = (args: readonly string[]) => {
    folder = args[args.indexOf('--outDir') + 1]
    expect(existsSync(folder)).toBe(true)
    return { status: 1 }
  }
  expect(() => buildFor('typed', run)).toThrow('The build failed')
  expect(folder).not.toBe('')
  expect(existsSync(folder)).toBe(false)
})

// Checks vite is started through node itself with the repo's own vite.js, never through npx, so the recorder starts on Windows too.
test('vite runs through node, never npx', () => {
  const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))
  const { command, args } = viteCommand(['build', '--mode', 'test'])
  expect(command).toBe(process.execPath)
  expect(args).toEqual([vite, 'build', '--mode', 'test'])
  expect(existsSync(args[0])).toBe(true)
  expect([command, ...args]).not.toContain('npx')
})

/** A typed round's beats as the recorder marks them, in ms since the recording started: three walkthrough steps, the typing and runs, the Duck's note, the fix, and the passing list. */
const BEATS: Beat[] = [
  { start: 2_000, end: 3_800, kind: 'reading' },
  { start: 3_800, end: 5_600, kind: 'reading' },
  { start: 5_600, end: 7_400, kind: 'reading' },
  { start: 7_400, end: 19_000, kind: 'action' },
  { start: 19_000, end: 22_000, kind: 'reading' },
  { start: 22_000, end: 30_000, kind: 'action' },
  { start: 30_000, end: 31_200, kind: 'reading' },
]

// Checks reading beats keep their length, action beats share one speed-up, and the clip fits in 15 seconds without being sped up more than it needs.
test('reading beats play at normal speed and action beats share the smallest speed-up that fits 15 seconds', () => {
  const plan = typedPlan(BEATS, TYPED_CLIP_SECONDS)
  const reading = plan.segments.filter((s) => s.kind === 'reading')
  for (const s of reading) expect(s.outMs).toBe(s.end - s.start)
  for (const s of plan.segments.filter((s) => s.kind === 'action')) expect(s.outMs).toBeCloseTo((s.end - s.start) / plan.factor, 6)
  expect(plan.factor).toBeGreaterThan(1)
  expect(plan.totalMs).toBeLessThanOrEqual(15_000)
  const slower = plan.segments.reduce((sum, s) => sum + (s.kind === 'action' ? (s.end - s.start) / (plan.factor - 0.1) : s.outMs), 0)
  expect(slower).toBeGreaterThan(14_500)
  expect(plan.totalMs).toBeGreaterThan(14_000)
})

// Checks a recording that already fits plays every beat at normal speed.
test('a typed recording that fits plays at normal speed', () => {
  const plan = typedPlan([{ start: 0, end: 4_000, kind: 'reading' }, { start: 4_000, end: 10_000, kind: 'action' }], TYPED_CLIP_SECONDS)
  expect(plan.factor).toBe(1)
  expect(plan.totalMs).toBe(10_000)
})

// Checks reading that would crowd out the action is cut back in step, so the clip still fits in 15 seconds.
test('reading that would fill the clip is shortened in step', () => {
  const beats: Beat[] = [
    { start: 0, end: 9_000, kind: 'reading' },
    { start: 9_000, end: 20_000, kind: 'action' },
    { start: 20_000, end: 29_000, kind: 'reading' },
  ]
  const plan = typedPlan(beats, TYPED_CLIP_SECONDS)
  const [first, , last] = plan.segments
  expect(first.outMs).toBeLessThan(9_000)
  expect(first.outMs).toBeCloseTo(last.outMs, 6)
  expect(first.end - first.start).toBe(first.outMs)
  expect(plan.totalMs).toBeLessThanOrEqual(15_000)
})

// Checks the typed clip's ffmpeg arguments cut each beat, play reading at normal speed, speed up action, join them, and keep the width, palette and metadata strip.
test("the typed clip's ffmpeg arguments cut and join the beats", () => {
  const plan = typedPlan(BEATS, TYPED_CLIP_SECONDS)
  const args = segmentGifArgs({ input: 'typed.webm', output: 'typed.gif', beats: BEATS, seconds: TYPED_CLIP_SECONDS })
  expect(args.slice(0, 3)).toEqual(['-y', '-i', 'typed.webm'])
  expect(args).not.toContain('-ss')
  expect(args).not.toContain('-t')
  const filter = args[args.indexOf('-filter_complex') + 1]
  expect(filter).toContain('[0:v]setpts=PTS-STARTPTS,split=7[s0][s1][s2][s3][s4][s5][s6];')
  expect(filter).toContain('[s0]trim=start=2:end=3.8,setpts=PTS-STARTPTS[v0];')
  expect(filter).toContain('[s4]trim=start=19:end=22,setpts=PTS-STARTPTS[v4];')
  expect(filter).toContain(`[s3]trim=start=7.4:end=19,setpts=PTS-STARTPTS,setpts=PTS/${plan.factor}[v3];`)
  expect(filter).toContain(`[s5]trim=start=22:end=30,setpts=PTS-STARTPTS,setpts=PTS/${plan.factor}[v5];`)
  expect(filter).toContain('[v0][v1][v2][v3][v4][v5][v6]concat=n=7:v=1:a=0,fps=10,scale=800:-1:flags=lanczos,split[a][b];')
  expect(filter).toContain('[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle')
  expect(args.slice(args.indexOf('-map_metadata'), args.indexOf('-map_metadata') + 2)).toEqual(['-map_metadata', '-1'])
  expect(args.slice(args.indexOf('-loop'), args.indexOf('-loop') + 2)).toEqual(['-loop', '0'])
  expect(args.at(-1)).toBe('typed.gif')
})

// Makes the one-pixel frames ffmpeg gives for a video, one color for each frame.
function frames(...colors: [number, number, number][]): Uint8Array {
  return Uint8Array.from(colors.flat())
}

/** The page's paper and the sync flash as a video keeps them, a little off the colors drawn. */
const PAPER: [number, number, number] = [244, 238, 226]
const FLASH: [number, number, number] = [249, 6, 243]

// Checks the sync flash is found at the first frame it fills, at 25 frames a second.
test('the sync flash is found in the video', () => {
  expect(flashTime(frames(PAPER, PAPER, PAPER, FLASH, FLASH, PAPER))).toBe(120)
})

// Checks a video with no flash in it stops the recording, since nothing then says where to cut.
test('a video with no sync flash is refused', () => {
  expect(() => flashTime(frames(PAPER, PAPER))).toThrow('sync flash')
})

// Checks every beat moves by as much as the video started late, and keeps its length and kind.
test('beats move by how late the video started', () => {
  const beats: Beat[] = [{ start: 4_000, end: 5_800, kind: 'reading' }, { start: 5_800, end: 9_000, kind: 'action' }]
  expect(shiftBeats(beats, 1_900)).toEqual([{ start: 2_100, end: 3_900, kind: 'reading' }, { start: 3_900, end: 7_100, kind: 'action' }])
})

// Lists the extension blocks in a GIF: comment blocks (0xFE) and the names of application blocks (0xFF).
function gifExtensions(gif: Buffer): { comments: number; apps: string[] } {
  const found = { comments: 0, apps: [] as string[] }
  const skipSubBlocks = (at: number): number => {
    while (at < gif.length && gif[at] !== 0) at += gif[at] + 1
    return at + 1
  }
  let at = 13 + (gif[10] & 0x80 ? 3 * 2 ** ((gif[10] & 7) + 1) : 0)
  while (at < gif.length && gif[at] !== 0x3b) {
    if (gif[at] === 0x21) {
      const label = gif[at + 1]
      if (label === 0xfe) found.comments++
      if (label === 0xff) found.apps.push(gif.subarray(at + 3, at + 3 + gif[at + 2]).toString('latin1'))
      at = skipSubBlocks(at + 2)
    } else {
      const flags = gif[at + 9]
      at += 10 + (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0) + 1
      at = skipSubBlocks(at)
    }
  }
  return found
}

/** Each README clip's GIF; the typed clip is checked once it has been recorded into docs/media. */
const GIFS = [
  { name: 'moth', url: new URL('../../docs/media/demo.gif', import.meta.url), optional: false },
  { name: 'typed', url: new URL('../../docs/media/demo-typed.gif', import.meta.url), optional: true },
] as const

// Checks each README clip is 800 px wide, under 3 MB, and carries only the standard loop block, with no comments or tool names; the typed clip, until it has been recorded, shows as skipped.
for (const { name, url, optional } of GIFS) {
  test.skipIf(optional && !existsSync(url))(`the README ${name} clip is 800 px wide, under 3 MB and has no metadata`, () => {
    const gif = readFileSync(url)
    expect(gif.subarray(0, 6).toString('latin1')).toBe('GIF89a')
    expect(gif.readUInt16LE(6)).toBe(800)
    expect(gif.length).toBeLessThan(3 * 1024 * 1024)
    expect(gifExtensions(gif)).toEqual({ comments: 0, apps: ['NETSCAPE2.0'] })
    expect(gif.toString('latin1')).not.toMatch(/Lavf|ffmpeg/i)
  })
}
