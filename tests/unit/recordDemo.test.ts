/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Checks the demo recorder turns the recorded fight into a README clip of at most 12 seconds, 800 px wide, with no metadata, and that the clip in docs/media is that clip.
 * Decision: Only the clip settings are tested here; the recording itself needs a browser, so it runs where Playwright's browsers are installed.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { CLIP_SECONDS, gifArgs, speedFor } from '../../scripts/record-demo.ts'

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

// Checks the README clip is 800 px wide, under 3 MB, and carries only the standard loop block, with no comments or tool names.
test('the README demo clip is 800 px wide, under 3 MB and has no metadata', () => {
  const gif = readFileSync(new URL('../../docs/media/demo.gif', import.meta.url))
  expect(gif.subarray(0, 6).toString('latin1')).toBe('GIF89a')
  expect(gif.readUInt16LE(6)).toBe(800)
  expect(gif.length).toBeLessThan(3 * 1024 * 1024)
  expect(gifExtensions(gif)).toEqual({ comments: 0, apps: ['NETSCAPE2.0'] })
  expect(gif.toString('latin1')).not.toMatch(/Lavf|ffmpeg/i)
})
