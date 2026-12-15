/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Loads the game's three fonts from the site itself.
 * Decision: Fontsource packages bundle the font files into the build, so nothing loads from another site and the Content Security Policy stays as it is. Only the Latin subset and the weights in use are loaded: Patrick Hand 400 for headings and bug names, Atkinson Hyperlegible 400 and 700 for body text, JetBrains Mono 400 for code.
 */
import '@fontsource/patrick-hand/latin-400.css'
import '@fontsource/atkinson-hyperlegible/latin-400.css'
import '@fontsource/atkinson-hyperlegible/latin-700.css'
import '@fontsource/jetbrains-mono/latin-400.css'

/** The CSS font stacks; the fallbacks only show while a font is still loading. */
export const FONTS = {
  hand: "'Patrick Hand', 'Comic Neue', cursive",
  body: "'Atkinson Hyperlegible', 'Verdana', sans-serif",
  code: "'JetBrains Mono', 'Consolas', monospace",
} as const
