/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.2
 * Intent: Checks the demo recorder turns the recorded fight into a README clip of at most 12 seconds, 800 px wide, with no metadata, and that the clip in docs/media is that clip.
 * Decision: Only the clip settings are tested here; the recording itself needs a browser, so it runs where Playwright's browsers are installed. Version 1.2 (stage 6, Task 12): the recorder has a second clip, a typed round, picked by the typed argument; it is held to 15 seconds and the same 3 MB, the moth clip's ffmpeg arguments are checked to be exactly what they were, and the typed clip's GIF gets the same width, size and metadata check as soon as it is in docs/media.
 */
import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { CLIP_SECONDS, CLIPS, clipFor, gifArgs, speedFor, TYPED_CLIP_SECONDS } from '../../scripts/record-demo.ts'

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
  { name: 'moth', url: new URL('../../docs/media/demo.gif', import.meta.url) },
  { name: 'typed', url: new URL('../../docs/media/demo-typed.gif', import.meta.url) },
] as const

// Checks each README clip is 800 px wide, under 3 MB, and carries only the standard loop block, with no comments or tool names.
test.each(GIFS)('the README $name clip is 800 px wide, under 3 MB and has no metadata', ({ name, url }) => {
  if (name === 'typed' && !existsSync(url)) return
  const gif = readFileSync(url)
  expect(gif.subarray(0, 6).toString('latin1')).toBe('GIF89a')
  expect(gif.readUInt16LE(6)).toBe(800)
  expect(gif.length).toBeLessThan(3 * 1024 * 1024)
  expect(gifExtensions(gif)).toEqual({ comments: 0, apps: ['NETSCAPE2.0'] })
  expect(gif.toString('latin1')).not.toMatch(/Lavf|ffmpeg/i)
})
