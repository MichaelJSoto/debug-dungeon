/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Puts the player's settings on the page as CSS variables and data attributes.
 * Decision: Everything goes on one root element so CSS can follow the settings without React re-rendering the whole tree; reduced motion is on if either the setting or the system asks, since the player may not know where the system setting lives.
 */
import type { SaveData } from '../core/save.ts'
import { paletteFor } from './tokens.ts'
import type { Palette } from './tokens.ts'

// The CSS variable name for each palette color.
const VARIABLES: Record<keyof Palette, string> = {
  paper: '--paper',
  ink: '--ink',
  inkSoft: '--ink-soft',
  accent: '--accent',
  onAccent: '--on-accent',
  pass: '--pass',
  damage: '--damage',
  heal: '--heal',
  line: '--line',
  focus: '--focus',
}

/** Applies colors, text size, theme, contrast and motion to the root element. */
export function applySettings(root: HTMLElement, settings: SaveData['settings'], systemReducedMotion: boolean): void {
  const palette = paletteFor(settings)
  for (const key of Object.keys(VARIABLES) as (keyof Palette)[]) {
    root.style.setProperty(VARIABLES[key], palette[key])
  }
  root.style.setProperty('--text-scale', String(settings.textScale))
  root.dataset.theme = settings.theme
  root.dataset.contrast = settings.highContrast ? 'high' : 'normal'
  root.dataset.motion = settings.reducedMotion || systemReducedMotion ? 'reduced' : 'full'
}
