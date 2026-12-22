/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.2
 * Intent: The settings view: text size, theme, reduced motion, high contrast, sound and volume, each a native control with a visible label, applied the moment it changes.
 * Decision: Native radios and checkboxes give keyboard, touch and screen reader support for free. Each change is saved right away and announced in a few words, so there is no Save button to forget. The view replaces the title's content instead of opening over it, so no panel sits inside another. Turning sound on, or picking a volume while it is on, plays one sample at the new volume, so the player hears what they picked; turning it off plays nothing. Volume stays usable while sound is off, so it can be set before sound goes back on. Sound sits after Comfort because it is a separate choice: reduced motion never turns sound off. Version 1.2 (stage 7): on a phone Done stays at the bottom edge, since it once sat below the first screen. The high contrast hint says stronger ink, not darker, since on the dark theme the ink gets lighter.
 */
import { useEffect, useId, useRef } from 'react'
import type { SaveData, Volume } from '../core/save.ts'
import { useGame } from '../app/GameProvider.tsx'
import { useSound } from '../app/SoundProvider.tsx'
import type { Sfx } from '../sound/sfx.ts'
import { Button } from '../ui/Button.tsx'
import { announce } from '../ui/LiveRegion.tsx'

type Settings = SaveData['settings']

const TEXT_SIZES: { value: Settings['textScale']; label: string }[] = [
  { value: 1, label: 'Normal' },
  { value: 1.25, label: 'Large' },
  { value: 1.5, label: 'Largest' },
]

const THEMES: { value: Settings['theme']; label: string; hint: string }[] = [
  { value: 'paper', label: 'Paper', hint: 'Dark ink on warm paper.' },
  { value: 'afterHours', label: 'After hours', hint: 'Chalk lines on a dark board.' },
]

/** The effect a sound or volume change plays, so the player hears what they picked. */
const SAMPLE: Sfx = 'testPass'

const VOLUMES: { value: Volume; label: string }[] = [
  { value: 'quiet', label: 'Quiet' },
  { value: 'medium', label: 'Medium' },
  { value: 'loud', label: 'Loud' },
]

// Renders the settings and calls onDone when the player is finished; focus starts on the heading.
export function SettingsPanel({ onDone }: { onDone: () => void }) {
  const { state, dispatch } = useGame()
  const settings = state.save.settings
  const heading = useRef<HTMLHeadingElement>(null)
  const ids = useId()
  const sound = useSound()

  useEffect(() => {
    heading.current?.focus()
  }, [])

  // Saves one setting and tells screen reader users what changed.
  function change(patch: Partial<Settings>, said: string) {
    dispatch({ type: 'settings', patch })
    announce(said)
  }

  return (
    <div className="stack">
      <h2 ref={heading} tabIndex={-1}>
        Settings
      </h2>

      <fieldset className="field">
        <legend>Text size</legend>
        {TEXT_SIZES.map((size) => (
          <label key={size.value} className="choice">
            <input
              type="radio"
              name={`${ids}-text`}
              checked={settings.textScale === size.value}
              onChange={() => change({ textScale: size.value }, `Text size set to ${size.label}.`)}
            />
            <span>{size.label}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="field">
        <legend>Theme</legend>
        {THEMES.map((theme) => (
          <label key={theme.value} className="choice">
            <input
              type="radio"
              name={`${ids}-theme`}
              checked={settings.theme === theme.value}
              aria-describedby={`${ids}-${theme.value}`}
              onChange={() => change({ theme: theme.value }, `Theme set to ${theme.label}.`)}
            />
            <span>
              {theme.label}
              <span id={`${ids}-${theme.value}`} className="choice-hint">
                {theme.hint}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      <fieldset className="field">
        <legend>Comfort</legend>
        <label className="choice">
          <input
            type="checkbox"
            checked={settings.reducedMotion}
            aria-describedby={`${ids}-motion`}
            onChange={(e) => change({ reducedMotion: e.target.checked }, `Reduce motion ${e.target.checked ? 'on' : 'off'}.`)}
          />
          <span>
            Reduce motion
            <span id={`${ids}-motion`} className="choice-hint">
              Stops wobble and shake. Moves become fades.
            </span>
          </span>
        </label>
        <label className="choice">
          <input
            type="checkbox"
            checked={settings.highContrast}
            aria-describedby={`${ids}-contrast`}
            onChange={(e) => change({ highContrast: e.target.checked }, `High contrast ${e.target.checked ? 'on' : 'off'}.`)}
          />
          <span>
            High contrast
            <span id={`${ids}-contrast`} className="choice-hint">
              Stronger ink and lines.
            </span>
          </span>
        </label>
      </fieldset>

      <fieldset className="field">
        <legend>Sound</legend>
        <label className="choice">
          <input
            type="checkbox"
            checked={settings.sound}
            aria-describedby={`${ids}-sound`}
            onChange={(e) => {
              change({ sound: e.target.checked }, `Sound effects ${e.target.checked ? 'on' : 'off'}.`)
              if (e.target.checked) sound(SAMPLE, settings.volume)
            }}
          />
          <span>
            Sound effects
            <span id={`${ids}-sound`} className="choice-hint">
              Short sounds, no music. Everything you hear is also on screen in words.
            </span>
          </span>
        </label>
      </fieldset>

      <fieldset className="field">
        <legend>Volume</legend>
        {VOLUMES.map((volume) => (
          <label key={volume.value} className="choice">
            <input
              type="radio"
              name={`${ids}-volume`}
              checked={settings.volume === volume.value}
              onChange={() => {
                change({ volume: volume.value }, `Volume set to ${volume.label}.`)
                if (settings.sound) sound(SAMPLE, volume.value)
              }}
            />
            <span>{volume.label}</span>
          </label>
        ))}
      </fieldset>

      <div className="actions settings-done">
        <Button variant="accent" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  )
}
