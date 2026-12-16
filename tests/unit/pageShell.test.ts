/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.2
 * Intent: Checks the files a visitor or a link preview sees before the game runs: the page's sharing tags, theme colors and no-JavaScript note, the favicon, the sharing card image, the 404 page and robots.txt.
 * Decision: These are plain files, so they are read straight from the repo; the browser test checks that the built site serves them with the right types.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

/** The site's address, the one every sharing tag points at. */
const SITE = 'https://dungeon.michaeljsoto.com'

// Reads a file from the repo root as text.
function read(path: string): string {
  return readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
}

// Finds the content of a meta tag by its name or property attribute.
function meta(html: string, key: string, media?: string): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/g) ?? []) {
    const named = tag.includes(`name="${key}"`) || tag.includes(`property="${key}"`)
    if (named && (media === undefined || tag.includes(`media="${media}"`))) return /content="([^"]*)"/.exec(tag)?.[1]
  }
  return undefined
}

const page = read('index.html')

// Checks the page describes itself for search results and link previews.
test('index.html has a description and the sharing tags', () => {
  expect(meta(page, 'description')).toMatch(/Python/)
  expect(meta(page, 'og:title')).toBe('Debug Dungeon')
  expect(meta(page, 'og:description')).toBe(meta(page, 'description'))
  expect(meta(page, 'og:image')).toBe(`${SITE}/social.png`)
  expect(meta(page, 'og:url')).toBe(`${SITE}/`)
  expect(meta(page, 'og:type')).toBe('website')
  expect(meta(page, 'twitter:card')).toBe('summary_large_image')
})

// Checks the browser bar matches each theme's paper color.
test('index.html sets a theme color for light and dark', () => {
  expect(meta(page, 'theme-color', '(prefers-color-scheme: light)')).toBe('#F6F1E7')
  expect(meta(page, 'theme-color', '(prefers-color-scheme: dark)')).toBe('#1E1D1B')
})

// Checks the page links the favicon and says what it needs when JavaScript is off.
test('index.html links the favicon and has the no-JavaScript note', () => {
  expect(page).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />')
  expect(page).toMatch(/<noscript>[\s\S]*Debug Dungeon needs JavaScript to run\.[\s\S]*<\/noscript>/)
})

// Checks nothing on the page shell reaches another origin, so the strict CSP holds.
test('index.html and 404.html load nothing from another origin', () => {
  for (const html of [page, read('public/404.html')]) {
    const sources = [...html.matchAll(/(?:src|href)="([^"]*)"/g)].map((m) => m[1])
    expect(sources.filter((s) => /^(https?:)?\/\//.test(s))).toEqual([])
  }
})

// Checks the favicon is a small SVG with nothing that runs.
test('favicon.svg is an SVG under 2 kB with no script', () => {
  const svg = read('public/favicon.svg')
  expect(svg.startsWith('<svg')).toBe(true)
  expect(Buffer.byteLength(svg)).toBeLessThan(2048)
  expect(svg).not.toMatch(/<script|on\w+=/i)
})

// Checks the 404 page is a plain page in the paper colors with a way home and no script.
test('404.html is a plain page with a link home', () => {
  const html = read('public/404.html')
  expect(html).toContain('<a class="home" href="/">Back to Debug Dungeon</a>')
  expect(html).toContain('#F6F1E7')
  expect(html).not.toMatch(/<script/i)
  expect(html).not.toContain('\u2014')
})

// Checks robots.txt lets every crawler in.
test('robots.txt allows all', () => {
  expect(read('public/robots.txt')).toBe('User-agent: *\nAllow: /\n')
})

// Lists the chunk types in a PNG file, in order.
function pngChunks(png: Buffer): string[] {
  const types: string[] = []
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) types.push(png.toString('latin1', at + 4, at + 8))
  return types
}

// Checks the sharing card is a 1200 by 630 PNG with no text or camera chunks that could name a tool.
test('social.png is a clean 1200 by 630 PNG', () => {
  const png = readFileSync(new URL('../../public/social.png', import.meta.url))
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
  expect(pngChunks(png).filter((type) => ['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME'].includes(type))).toEqual([])
  expect(png.length).toBeLessThan(300 * 1024)
})
