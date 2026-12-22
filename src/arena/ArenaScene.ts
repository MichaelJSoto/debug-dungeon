/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.7
 * Intent: The Phaser scene behind the fight screen: draws the current bug and plays each step of a turn (wobbles, floating numbers, the squash, a skipped bug turn, floor 3's plates, Topple, Vanish misses and a with block's end).
 * Decision: The scene only decorates. React owns every button and all the text, the canvas is hidden from screen readers, and each step's meaning is also read out by the live region. Commands that arrive before Phaser is ready wait in a queue. Reduced motion swaps every movement for a fade of the same length. Version 1.4 (stage 5): a plate and a Topple float a word by the player, and a Vanish miss floats missed by the bug the way a fizzle does; the pile drawn on the player's side is the fight screen's, in Task 7. Version 1.5 (stage 5, Task 6): a with block's end floats plates cleared by the player when it cleared any, and closed when there was nothing to clear. Version 1.6 (stage 5, Task 11): a local nameError floats UnboundLocalError, the word Python uses, in place of NameError. Version 1.7 (stage 6, Task 8): a floating word wider than the whole arena, which a tiny arena on a short phone with the Linter can make of UnboundLocalError, shrinks just enough to fit, and a word floated by its middle moves in from an edge only as far as it must, so the canvas never cuts a word off. In a test build only, each float writes its box in game pixels on the canvas as data-float, so the fight spec can measure the word on a real phone layout; a production build strips that line.
 */
import Phaser from 'phaser'
import { PALETTES } from '../ui/tokens.ts'
import type { Palette } from '../ui/tokens.ts'
import { drawSketch } from './drawSketch.ts'
import { floatFit, floatLeft, floatMiddle, floatSize, hpChange } from './floatText.ts'
import { SKETCHES } from './sketches.ts'
import type { ArenaCommand, ArenaSubject, StageStep } from './types.ts'

/** The arena's size in game pixels; Phaser scales it to fit the page. */
export const ARENA_WIDTH = 640
export const ARENA_HEIGHT = 360
/** Where the bug stands and where hits on the player show. */
const BUG_AT = { x: 430, y: 176 }
const PLAYER_AT = { x: 150, y: 270 }
/** Where the bug's HP changes show: to the right of its head, clear of the sketch. */
const BUG_HP_AT = { x: 480, y: 96 }
/** The bug sketch is drawn at twice its shown size so lines stay sharp. */
const SKETCH_PIXELS = 512
const SKETCH_SHOWN = 240
const TEXTURE_KEY = 'arena-bug'
/** How far a floating number rises before it fades. */
const FLOAT_RISE = 44
const NUMBER_FONT = '"Atkinson Hyperlegible", system-ui, sans-serif'
const WORD_FONT = '"Patrick Hand", "Comic Sans MS", cursive'

// The fight arena scene.
export class ArenaScene extends Phaser.Scene {
  private pending: ArenaCommand[] = []
  private ready = false
  private palette: Palette = PALETTES.paper
  private reducedMotion = false
  private subject: ArenaSubject | null = null
  private seed = 1
  private sketch: HTMLCanvasElement | null = null
  private texture: Phaser.Textures.CanvasTexture | null = null
  private bug: Phaser.GameObjects.Image | null = null

  // Names the scene so Phaser can find it.
  constructor() {
    super({ key: 'arena' })
  }

  // Builds the bug's canvas texture, hides the canvas from screen readers and input, and plays any waiting commands.
  create(): void {
    this.game.canvas.setAttribute('aria-hidden', 'true')
    this.game.canvas.style.pointerEvents = 'none'
    this.sketch = document.createElement('canvas')
    this.sketch.width = SKETCH_PIXELS
    this.sketch.height = SKETCH_PIXELS
    this.texture = this.textures.addCanvas(TEXTURE_KEY, this.sketch)
    this.bug = this.add.image(BUG_AT.x, BUG_AT.y, TEXTURE_KEY).setDisplaySize(SKETCH_SHOWN, SKETCH_SHOWN).setVisible(false)
    this.ready = true
    for (const cmd of this.pending.splice(0)) this.apply(cmd)
  }

  // Carries out one command now, or queues it until the scene is ready.
  apply(cmd: ArenaCommand): void {
    if (!this.ready) {
      this.pending.push(cmd)
      return
    }
    switch (cmd.kind) {
      case 'show':
        this.subject = cmd.bugId
        this.seed = 1
        this.bug?.setVisible(true).setAlpha(1).setScale(this.baseScale()).setPosition(BUG_AT.x, BUG_AT.y)
        this.redraw()
        return
      case 'look':
        this.palette = cmd.palette
        this.reducedMotion = cmd.reducedMotion
        this.redraw()
        return
      case 'step':
        this.play(cmd.step)
    }
  }

  // Returns the image scale that shows the sketch at its normal size.
  private baseScale(): number {
    return SKETCH_SHOWN / SKETCH_PIXELS
  }

  // Draws the current subject onto the bug texture with the current seed and palette.
  private redraw(): void {
    if (!this.sketch || !this.texture || !this.subject) return
    drawSketch(this.sketch, SKETCHES[this.subject], this.palette, this.seed)
    this.texture.refresh()
  }

  // Plays one step of a turn over the step's length.
  private play(step: StageStep): void {
    const bug = this.bug
    switch (step.kind) {
      case 'hitBug':
        this.wobble(step.ms)
        this.float(hpChange(-step.amount), this.palette.damage, BUG_HP_AT.x, BUG_HP_AT.y, step.ms, NUMBER_FONT, 'left')
        return
      case 'healBug':
        this.float(hpChange(step.amount), this.palette.heal, BUG_HP_AT.x, BUG_HP_AT.y, step.ms, NUMBER_FONT, 'left')
        return
      case 'hitPlayer':
        if (!this.reducedMotion) this.cameras.main.shake(step.ms, 0.004)
        this.float(hpChange(-step.amount), this.palette.damage, PLAYER_AT.x, PLAYER_AT.y, step.ms, NUMBER_FONT)
        return
      case 'blocked':
        this.float('blocked', this.palette.ink, PLAYER_AT.x, PLAYER_AT.y, step.ms, WORD_FONT)
        return
      case 'fizzle':
        this.float('fizzle', this.palette.inkSoft, BUG_AT.x - 90, BUG_AT.y - 90, step.ms, WORD_FONT)
        return
      case 'nameError':
        this.float(step.local ? 'UnboundLocalError' : 'NameError', this.palette.inkSoft, BUG_AT.x - 90, BUG_AT.y - 90, step.ms, WORD_FONT)
        return
      case 'loopBroken':
        this.float('break', this.palette.ink, BUG_AT.x, BUG_AT.y - 130, step.ms, WORD_FONT)
        return
      case 'gnaw':
        this.float('gnaw', this.palette.inkSoft, PLAYER_AT.x, PLAYER_AT.y - 40, step.ms, WORD_FONT)
        return
      case 'interrupted':
        this.float('interrupted', this.palette.ink, BUG_AT.x, BUG_AT.y - 130, step.ms, WORD_FONT)
        return
      case 'plate':
        this.float('+1 plate', this.palette.inkSoft, PLAYER_AT.x, PLAYER_AT.y - 40, step.ms, WORD_FONT)
        return
      case 'topple':
        this.float('topple', this.palette.ink, PLAYER_AT.x, PLAYER_AT.y - 40, step.ms, WORD_FONT)
        return
      case 'missed':
        this.float('missed', this.palette.inkSoft, BUG_AT.x - 90, BUG_AT.y - 90, step.ms, WORD_FONT)
        return
      case 'closed':
        this.float(step.plates > 0 ? 'plates cleared' : 'closed', this.palette.inkSoft, PLAYER_AT.x, PLAYER_AT.y - 40, step.ms, WORD_FONT)
        return
      case 'squashed':
        if (!bug) return
        this.tweens.add(
          this.reducedMotion
            ? { targets: bug, alpha: 0.25, duration: step.ms, ease: 'Cubic.easeOut' }
            : { targets: bug, scaleY: this.baseScale() * 0.15, y: BUG_AT.y + 100, duration: step.ms, ease: 'Cubic.easeOut' },
        )
        return
      case 'bugTurn':
        if (!bug || this.reducedMotion) return
        this.tweens.add({ targets: bug, y: BUG_AT.y - 8, duration: step.ms / 2, yoyo: true, ease: 'Cubic.easeOut' })
        return
      case 'highlight':
      case 'unreached':
        return
    }
  }

  // Shows a hit on the bug: a redraw with a new wobble and a short sideways shake, or a quick fade under reduced motion.
  private wobble(ms: number): void {
    const bug = this.bug
    if (!bug) return
    if (this.reducedMotion) {
      this.tweens.add({ targets: bug, alpha: 0.55, duration: ms / 2, yoyo: true, ease: 'Cubic.easeOut' })
      return
    }
    this.seed += 1
    this.redraw()
    this.tweens.add({ targets: bug, x: BUG_AT.x + 8, duration: ms / 4, yoyo: true, repeat: 1, ease: 'Cubic.easeOut', onComplete: () => bug.setX(BUG_AT.x) })
  }

  // Floats a short word or number that rises and fades over ms, or only fades under reduced motion; x is its middle, or its left edge when asked. A word wider than the arena shrinks to fit it, and either kind stays inside the arena's edges.
  private float(text: string, color: string, x: number, y: number, ms: number, fontFamily: string, from: 'middle' | 'left' = 'middle'): void {
    const fontSize = `${floatSize(this.scale.displayScale.y)}px`
    const label = this.add.text(x, y, text, { fontFamily, fontSize, color }).setOrigin(from === 'left' ? 0 : 0.5, 0.5)
    label.setScale(floatFit(label.width, ARENA_WIDTH))
    label.setX(from === 'left' ? floatLeft(x, label.displayWidth, ARENA_WIDTH) : floatMiddle(x, label.displayWidth, ARENA_WIDTH))
    if (import.meta.env.MODE === 'test') {
      const box = label.getBounds()
      this.game.canvas.dataset.float = JSON.stringify({ text, x: box.x, y: box.y, width: box.width, height: box.height })
    }
    this.tweens.add({
      targets: label,
      alpha: 0,
      y: this.reducedMotion ? y : y - FLOAT_RISE,
      duration: Math.max(ms * 2, 400),
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    })
  }
}
