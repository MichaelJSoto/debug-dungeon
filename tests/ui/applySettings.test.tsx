/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.2
 * Intent: Checks the player's settings reach the page as CSS variables and data attributes, and that reduced motion leaves sound alone.
 * Decision: Tests run against a fresh element rather than the real document root, so no test leaves a theme behind for the next. The sound check runs the real app with a fake sound loader, because reduced motion and sound meet only in the running game, and it cleans the root afterwards. Version 1.2 (stage 7): the largest text's mark on the root is checked.
 */
import { render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../src/App.tsx'
import type { SoundPlayer } from '../../src/sound/sfx.ts'
import { applySettings } from '../../src/ui/applySettings.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { initialGame } from '../../src/game/flow.ts'
import { memoryStorage } from './support/memoryStorage.ts'
import { HIGH_CONTRAST, PALETTES } from '../../src/ui/tokens.ts'

// Clears what the app test put on the real root element.
afterEach(() => {
  document.documentElement.removeAttribute('style')
  for (const key of ['theme', 'contrast', 'motion', 'text']) delete document.documentElement.dataset[key]
})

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

// Checks only the largest text marks the root, which is what a phone's roomier layouts follow, since a media query can't see the text size.
test('only the largest text marks the root', () => {
  const root = freshRoot()
  for (const [textScale, mark] of [[1, 'normal'], [1.25, 'normal'], [1.5, 'largest']] as const) {
    applySettings(root, { ...DEFAULT_SAVE.settings, textScale }, false)
    expect(root.dataset.text).toBe(mark)
  }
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

// Checks reduced motion is on the page and sound still plays: only the sound switch turns sound off.
test('reduced motion leaves sound on', async () => {
  const played: string[] = []
  const player: SoundPlayer = { unlock: vi.fn(), play: (sfx, volume) => void played.push(`${sfx}@${volume}`), suspend: vi.fn(), resume: vi.fn() }
  const save = structuredClone(DEFAULT_SAVE)
  const initial = initialGame({ ...save, settings: { ...save.settings, reducedMotion: true } }, false)
  render(<App storage={memoryStorage()} initial={initial} sound={() => Promise.resolve(player)} />)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  expect(document.documentElement.dataset.motion).toBe('reduced')
  await user.click(screen.getByRole('radio', { name: 'Quiet' }))
  expect(played).toEqual(['testPass@quiet'])
})
