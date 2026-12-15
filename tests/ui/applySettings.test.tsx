/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the player's settings reach the page as CSS variables and data attributes.
 * Decision: Tests run against a fresh element rather than the real document root, so no test leaves a theme behind for the next.
 */
import { expect, test } from 'vitest'
import { applySettings } from '../../src/ui/applySettings.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { HIGH_CONTRAST, PALETTES } from '../../src/ui/tokens.ts'

// Makes a root element to apply settings to.
function freshRoot(): HTMLElement {
  return document.createElement('div')
}

// Checks the text size setting becomes the --text-scale variable.
test('applySettings sets --text-scale to 1.5', () => {
  const root = freshRoot()
  applySettings(root, { ...DEFAULT_SAVE.settings, textScale: 1.5 }, false)
  expect(root.style.getPropertyValue('--text-scale')).toBe('1.5')
})

// Checks the palette colors land as CSS variables.
test('paper colors are set as CSS variables', () => {
  const root = freshRoot()
  applySettings(root, DEFAULT_SAVE.settings, false)
  expect(root.style.getPropertyValue('--paper')).toBe(PALETTES.paper.paper)
  expect(root.style.getPropertyValue('--ink')).toBe(PALETTES.paper.ink)
  expect(root.style.getPropertyValue('--accent')).toBe(PALETTES.paper.accent)
  expect(root.style.getPropertyValue('--on-accent')).toBe(PALETTES.paper.onAccent)
})

// Checks reduced motion turns on from either the setting or the system.
test('reduced motion is on when the setting is on or the system asks for it', () => {
  const fromSetting = freshRoot()
  applySettings(fromSetting, { ...DEFAULT_SAVE.settings, reducedMotion: true }, false)
  expect(fromSetting.dataset.motion).toBe('reduced')

  const fromSystem = freshRoot()
  applySettings(fromSystem, DEFAULT_SAVE.settings, true)
  expect(fromSystem.dataset.motion).toBe('reduced')

  const neither = freshRoot()
  applySettings(neither, DEFAULT_SAVE.settings, false)
  expect(neither.dataset.motion).toBe('full')
})

// Checks the theme and high contrast choices are on the root for CSS to use.
test('theme and high contrast set their data attributes', () => {
  const root = freshRoot()
  applySettings(root, { ...DEFAULT_SAVE.settings, theme: 'afterHours', highContrast: true }, false)
  expect(root.dataset.theme).toBe('afterHours')
  expect(root.dataset.contrast).toBe('high')
  expect(root.style.getPropertyValue('--paper')).toBe(HIGH_CONTRAST.afterHours.paper)
})

// Checks a second call replaces the first rather than leaving old values.
test('applying settings again switches back cleanly', () => {
  const root = freshRoot()
  applySettings(root, { ...DEFAULT_SAVE.settings, theme: 'afterHours', highContrast: true, textScale: 1.25 }, true)
  applySettings(root, DEFAULT_SAVE.settings, false)
  expect(root.dataset.theme).toBe('paper')
  expect(root.dataset.contrast).toBe('normal')
  expect(root.dataset.motion).toBe('full')
  expect(root.style.getPropertyValue('--text-scale')).toBe('1')
  expect(root.style.getPropertyValue('--paper')).toBe(PALETTES.paper.paper)
})
