/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Puts the fight arena into a page element and hands back a small handle to drive it and remove it.
 * Decision: Phaser and the scene are loaded with a dynamic import here, so the title and map screens never download the game engine. The canvas background is transparent so the paper texture shows through.
 */
import type { ArenaCommand, ArenaHandle } from './types.ts'

// Loads Phaser, starts one game in the parent element, and returns a handle that sends commands to it and destroys it.
export async function mountArena(parent: HTMLElement): Promise<ArenaHandle> {
  const [{ default: Phaser }, { ArenaScene, ARENA_WIDTH, ARENA_HEIGHT }] = await Promise.all([import('phaser'), import('./ArenaScene.ts')])
  const scene = new ArenaScene()
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    transparent: true,
    banner: false,
    audio: { noAudio: true },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene,
  })
  let gone = false
  return {
    // Passes a command to the scene unless the arena was destroyed.
    send(cmd: ArenaCommand) {
      if (!gone) scene.apply(cmd)
    },
    // Stops the game and removes its canvas; a second call does nothing.
    destroy() {
      if (gone) return
      gone = true
      game.destroy(true)
    },
  }
}
