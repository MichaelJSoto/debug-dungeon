/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: The game's shared look: colors, motion, spacing and type, used by both the page (as CSS variables) and the Phaser arena.
 * Decision: One source for both so the canvas and the page can never drift apart. #D9572B stays the button fill everywhere, but neither the paper color nor the ink reaches 4.5 to 1 on it, so text on the accent uses a very dark warm brown (#1A1410) that does, without being pure black.
 */
import type { SaveData } from '../core/save.ts'

/** The two looks the player can pick. */
export type ThemeName = 'paper' | 'afterHours'

/** Every color a screen or the arena draws with. */
export interface Palette {
  /** Page background. */
  paper: string
  /** Main text and sketch lines. */
  ink: string
  /** Secondary text such as hints and captions. */
  inkSoft: string
  /** The one thing to press next. */
  accent: string
  /** Text on an accent button. */
  onAccent: string
  /** A passed test, always beside a check mark. */
  pass: string
  /** Damage, always beside a cross. */
  damage: string
  /** A bug healing, always beside a plus. */
  heal: string
  /** Borders and dividers (not text). */
  line: string
  /** The keyboard focus outline. */
  focus: string
}

/** The normal palettes. */
export const PALETTES: Record<ThemeName, Palette> = {
  paper: {
    paper: '#F6F1E7',
    ink: '#2B2A28',
    inkSoft: '#5C574F',
    accent: '#D9572B',
    onAccent: '#1A1410',
    pass: '#2F6B3A',
    damage: '#B3261E',
    heal: '#2E5E8C',
    line: '#8A847A',
    focus: '#1D4E89',
  },
  afterHours: {
    paper: '#1E1D1B',
    ink: '#EDE8DC',
    inkSoft: '#B9B2A4',
    accent: '#D9572B',
    onAccent: '#1A1410',
    pass: '#7BC88A',
    damage: '#F08A7E',
    heal: '#8AB8E6',
    line: '#7A746A',
    focus: '#9CC3F0',
  },
}

/** The high contrast palettes: same hues, pushed further apart. */
export const HIGH_CONTRAST: Record<ThemeName, Palette> = {
  paper: {
    paper: '#FBF8F1',
    ink: '#1A1917',
    inkSoft: '#3A3833',
    accent: '#D9572B',
    onAccent: '#1A1410',
    pass: '#1F4F29',
    damage: '#8C1A14',
    heal: '#1D436A',
    line: '#4A4640',
    focus: '#123A6B',
  },
  afterHours: {
    paper: '#141312',
    ink: '#F7F3EA',
    inkSoft: '#D6D0C4',
    accent: '#D9572B',
    onAccent: '#1A1410',
    pass: '#9EE0AB',
    damage: '#FFB0A6',
    heal: '#B3D4F5',
    line: '#A39C90',
    focus: '#BBD8F8',
  },
}

/** Picks the palette for the player's theme and contrast settings. */
export function paletteFor(settings: SaveData['settings']): Palette {
  return (settings.highContrast ? HIGH_CONTRAST : PALETTES)[settings.theme]
}

/** Motion timings in ms and the one easing curve (ease-out, no overshoot, no bounce). */
export const MOTION = { fast: 150, base: 200, slow: 250, easing: 'cubic-bezier(0.2, 0, 0, 1)' } as const

/** The spacing scale in px, built on 4. */
export const SPACE = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const

/** Type sizes in px before the player's text scale; code is never smaller than body text. */
export const TYPE = { body: 18, small: 16, code: 18, h3: 22, h2: 28, h1: 35, lineHeight: 1.5 } as const

/** The smallest touch target in CSS px. */
export const MIN_TARGET = 44
