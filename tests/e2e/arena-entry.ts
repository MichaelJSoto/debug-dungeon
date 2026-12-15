/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Script for the arena test page: mounts the arena and hands Playwright a small window.arena API to drive it.
 * Decision: It goes through mountArena exactly as the fight screen will, so the dynamic Phaser load and the Content Security Policy are tested together.
 */
import { mountArena } from '../../src/arena/mountArena.ts'
import type { ArenaCommand, ArenaHandle } from '../../src/arena/types.ts'
import { PALETTES } from '../../src/ui/tokens.ts'

/** What the Playwright spec can reach on the arena test page. */
export interface ArenaTestApi {
  ready: Promise<void>
  send(cmd: ArenaCommand): void
  afterHours(): void
  reducedMotion(): void
  destroy(): void
}

declare global {
  interface Window {
    arena: ArenaTestApi
  }
}

let handle: ArenaHandle | null = null
const ready = mountArena(document.getElementById('stage')!).then((h) => {
  handle = h
})

window.arena = {
  ready,
  // Sends one command to the mounted arena.
  send: (cmd) => handle?.send(cmd),
  // Switches the arena and the page to the after hours colors.
  afterHours: () => {
    document.body.style.background = PALETTES.afterHours.paper
    handle?.send({ kind: 'look', palette: PALETTES.afterHours, reducedMotion: false })
  },
  // Turns on reduced motion in the paper colors.
  reducedMotion: () => {
    document.body.style.background = PALETTES.paper.paper
    handle?.send({ kind: 'look', palette: PALETTES.paper, reducedMotion: true })
  },
  // Removes the arena from the page.
  destroy: () => handle?.destroy(),
}
