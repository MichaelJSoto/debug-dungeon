/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the shared colors meet the readability and look rules from the design doc.
 * Decision: Every text color is checked against the background it sits on in all four palettes (paper, after hours, and the high contrast version of each), so a color change that hurts readability fails here before it reaches a screen.
 */
import { describe, expect, test } from 'vitest'
import { contrastRatio } from '../../src/ui/contrast.ts'
import { HIGH_CONTRAST, MOTION, PALETTES, paletteFor } from '../../src/ui/tokens.ts'
import type { Palette } from '../../src/ui/tokens.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'

const ALL: [string, Palette][] = [
  ['paper', PALETTES.paper],
  ['afterHours', PALETTES.afterHours],
  ['paper high contrast', HIGH_CONTRAST.paper],
  ['afterHours high contrast', HIGH_CONTRAST.afterHours],
]

const TEXT_PAIRS: [keyof Palette, keyof Palette][] = [
  ['ink', 'paper'],
  ['inkSoft', 'paper'],
  ['onAccent', 'accent'],
  ['pass', 'paper'],
  ['damage', 'paper'],
  ['heal', 'paper'],
  ['focus', 'paper'],
]

describe('contrastRatio', () => {
  // Checks the formula against the best-known pair: black on white is 21 to 1.
  test('contrastRatio of #000000 on #ffffff is 21', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
  })

  // Checks the order of the two colors does not matter.
  test('contrastRatio is the same either way round', () => {
    expect(contrastRatio('#2B2A28', '#F6F1E7')).toBeCloseTo(contrastRatio('#F6F1E7', '#2B2A28'), 10)
  })
})

describe.each(ALL)('%s palette', (_name, palette) => {
  // Checks every text color is readable on its background (WCAG AA, 4.5 to 1).
  test.each(TEXT_PAIRS)('%s on %s meets 4.5 to 1', (fg, bg) => {
    expect(contrastRatio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(4.5)
  })

  // Checks the design rule against pure black and pure white.
  test('no color is pure black or pure white', () => {
    for (const value of Object.values(palette)) {
      expect(value.toLowerCase()).not.toBe('#000000')
      expect(value.toLowerCase()).not.toBe('#ffffff')
    }
  })

  // Checks the accent is the one orange from the design doc in every palette.
  test('accent is #D9572B', () => {
    expect(palette.accent).toBe('#D9572B')
  })
})

// Checks the paper theme uses the three colors the design doc names.
test('paper theme uses #F6F1E7, #2B2A28 and #D9572B', () => {
  expect(PALETTES.paper.paper).toBe('#F6F1E7')
  expect(PALETTES.paper.ink).toBe('#2B2A28')
  expect(PALETTES.paper.accent).toBe('#D9572B')
})

// Checks the after hours background is the one the design doc names.
test('after hours background is #1E1D1B', () => {
  expect(PALETTES.afterHours.paper).toBe('#1E1D1B')
})

// Checks paletteFor picks the high contrast palette for the chosen theme.
test('paletteFor follows theme and high contrast', () => {
  expect(paletteFor(DEFAULT_SAVE.settings)).toBe(PALETTES.paper)
  expect(paletteFor({ ...DEFAULT_SAVE.settings, theme: 'afterHours', highContrast: true })).toBe(HIGH_CONTRAST.afterHours)
})

// Checks motion stays in the 150 to 250 ms range with no overshoot in the easing curve.
test('motion is 150 to 250 ms and the easing never overshoots', () => {
  expect([MOTION.fast, MOTION.base, MOTION.slow]).toEqual([150, 200, 250])
  const points = MOTION.easing.match(/[\d.]+/g)!.map(Number)
  expect(points).toHaveLength(4)
  expect(points.every((p) => p >= 0 && p <= 1)).toBe(true)
})
