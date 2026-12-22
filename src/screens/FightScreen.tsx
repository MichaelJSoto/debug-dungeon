/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 2.4
 * Intent: The card fight screen: the bug and its next move, the arena, your HP and Compute, this turn's program, and the hand with End turn.
 * Decision: End turn first works out the after-turn fight with the same pure rules the game flow uses, plays that turn's log as steps (arena, numbers and live region together), and only then sends endTurn, so a winning or losing turn is seen before the screen changes. All input is locked while a turn plays; any key or tap skips to the end, and a press that skips does nothing else. End turn takes the accent only when no card can be played, so the screen never has two loud buttons. In the tutorial the senior dev's note sits under the bug's header, above the arena, so it never covers the hand; the moth's note changes once the first card is played. An arena that fails to load leaves the fight playable without it and asks whether a newer version is online. Either way the screen tells the runner the fight is up, so Python starts loading only once the fight is on screen. The same after-turn fight also previews this turn's program: the lines a raise would keep from running are greyed as the player builds it, and the bug's header says it is interrupted when the program will make it skip its move. A saved strike() shows as the program's first line. An armed shove, like an armed null pointer, is read out when the turn it hits starts, because by then the header has moved on to the Imp's next move. The bug's name and intent words come from bugForFight, the same bug the fight was started with, so a tough floor 2 room shows its tougher damage numbers, never floor 1's. A run started with the Linter perk shows the move after the next one too, from upcomingIntents and in the same bug's words; when this turn's program will interrupt the bug, the next move is the skip and the one after it is the move the bug skipped, since a skipped turn doesn't move the bug on in its list. The tutorial never has perks, so its header is unchanged. Sound follows the same playback steps, one effect where each step happens (the first line's tick, a hit, a heal, a block), so a skipped turn drops its sounds along with its steps; a played card ticks like a pencil. Version 2.1 (stage 5): the Ogre's Topple words come from toppleText, worked out from the fight's plates as they are now, so the header always names the real total; the Linter's look ahead keeps the general Topple words, since the plates then are not known yet. An armed Vanish is warned about in the program panel and read out when the turn it hits starts, the same way as a null pointer. Version 2.2 (stage 5, Task 7): the Ogre's plates show on the player's side as a pile (PlatePile) that says its count in words; while a turn plays, the count steps with the playback, one more on a Stack and none after a Topple or a with block's end, so the pile and the live region tell the same story. Version 2.3 (stage 6): the fight says while a turn is playing out, so the stylesheet can keep a phone's cards under an open senior dev note between turns and bring the picture back to the top while there is something to watch. Version 2.4 (stage 7): Take back names the last card as its line reads in the program, so a print after x = 5 is taken back as print(x); a break that a def turns into a commented pass keeps the card's own name.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { systemReducedMotion } from '../app/browser.ts'
import { useGame } from '../app/GameProvider.tsx'
import { useUpdateCheck } from '../app/useUpdateCheck.ts'
import { useRunner } from '../app/RunnerProvider.tsx'
import { useSound } from '../app/SoundProvider.tsx'
import { stageScript } from '../arena/stageScript.ts'
import type { ArenaHandle, StageStep } from '../arena/types.ts'
import type { Sfx } from '../sound/sfx.ts'
import { BUGS, INTERRUPTED_TEXT, toppleText, upcomingIntents } from '../core/bugs.ts'
import type { BugDef, BugId, Intent } from '../core/bugs.ts'
import { LINTER_MOVES } from '../core/perks.ts'
import type { Card } from '../core/cards.ts'
import { COMPUTE_PER_TURN } from '../core/fight.ts'
import { cardFace } from '../core/cardText.ts'
import { programLines } from '../core/program.ts'
import type { ProgramLine } from '../core/program.ts'
import { bugForFight, fightAfterTurn } from '../game/flow.ts'
import { announce } from '../ui/LiveRegion.tsx'
import { StickyNote } from '../ui/StickyNote.tsx'
import { paletteFor } from '../ui/tokens.ts'
import { BugHeader, HpBar } from './fight/BugHeader.tsx'
import type { AfterMove } from './fight/BugHeader.tsx'
import { Hand } from './fight/Hand.tsx'
import { PlatePile } from './fight/PlatePile.tsx'
import { NULL_POINT_WARNING, ProgramPanel, VANISH_WARNING } from './fight/ProgramPanel.tsx'
import { usePlayback } from './fight/usePlayback.ts'
import { DevNote } from './tutorial/DevNote.tsx'
import { mothNoteKey } from '../content/seniorDevNotes.ts'

/** The fixed reshuffle note. */
export const RESHUFFLED_NOTE = 'Your draw pile ran out, so your discards were shuffled back in.'
/** What the live region reads when a shove is armed for this turn's program: the Imp's shove words, said for the turn they hit. */
export const SHOVE_WARNING = 'Shoved: the first block in this turn\'s program loses its indent, so the card under it runs once, outside the block.'
/** The sound each playback step makes, if any; the line tick is only for the turn's first line, so it isn't busy. */
const STEP_SOUND: Partial<Record<StageStep['kind'], Sfx>> = { hitBug: 'bugHit', hitPlayer: 'playerHit', healBug: 'heal', blocked: 'block' }
/** How long after a skip other presses are ignored, so the press that skipped does not also act. */
const SKIP_GUARD_MS = 400

// Works out the Linter's second line: the skipped move itself when this turn interrupts the bug, otherwise the move after the next one.
function afterMove(bug: BugDef, moves: Intent[], interrupting: boolean): AfterMove | undefined {
  const move = interrupting ? moves[0] : moves[1]
  return move && { kind: move.kind, text: bug.intentText[move.kind] ?? '' }
}

/** The numbers shown while a turn plays, stepping with each hit and heal, and the plates stepping with each Stack, Topple and with block's end. */
interface Shown {
  bugHp: number
  playerHp: number
  plates: number
  line: number | null
}

// Names the last card as its line reads in the program, so Take back always matches what is on screen; a line that carries a comment (a break inside a def) keeps the card's own code, which is what the player played.
function takeBackCode(card: Card, lines: readonly ProgramLine[]): string {
  const text = lines.find((line) => line.cardUid === card.uid)?.text.trim()
  return text === undefined || text.includes('#') ? cardFace(card).code : text
}

// Renders the card fight screen; arena mounts the Phaser arena into its box (tests pass a fake).
export function FightScreen({ arena }: { arena: (el: HTMLElement) => Promise<ArenaHandle> }) {
  const { state, dispatch } = useGame()
  const { check } = useUpdateCheck()
  const checkRef = useRef(check)
  checkRef.current = check
  const { fightShown } = useRunner()
  const sound = useSound()
  const shownRef = useRef(fightShown)
  shownRef.current = fightShown
  const fight = state.fight!
  const bug = bugForFight(state) ?? BUGS[fight.bug.id as BugId]
  const settings = state.save.settings
  const reducedMotion = settings.reducedMotion || systemReducedMotion()
  const palette = paletteFor(settings)
  const [steps, setSteps] = useState<StageStep[]>([])
  const [shown, setShown] = useState<Shown | null>(null)
  const arenaBox = useRef<HTMLDivElement>(null)
  const handle = useRef<ArenaHandle | null>(null)
  const handRow = useRef<HTMLDivElement>(null)
  const skippedAt = useRef(-Infinity)
  const ticked = useRef(false)
  const look = useRef({ palette, reducedMotion, bugId: bug.id })
  look.current = { palette, reducedMotion, bugId: bug.id }

  // Mounts the arena once; a mount that finishes after the screen has gone is destroyed at once, and one that fails asks for a newer version.
  useEffect(() => {
    let gone = false
    const box = arenaBox.current
    if (!box) return
    arena(box)
      .then((h) => {
        if (gone) return h.destroy()
        handle.current = h
        shownRef.current()
        h.send({ kind: 'look', palette: look.current.palette, reducedMotion: look.current.reducedMotion })
        h.send({ kind: 'show', bugId: look.current.bugId })
      })
      .catch(() => {
        if (gone) return
        shownRef.current()
        checkRef.current()
      })
    return () => {
      gone = true
      handle.current?.destroy()
      handle.current = null
    }
  }, [arena])

  // Keeps the arena's colors and motion in step with the settings.
  useEffect(() => {
    handle.current?.send({ kind: 'look', palette, reducedMotion })
  }, [palette, reducedMotion])

  // Applies one playback step to the arena, the numbers, the live region and the sound.
  const onStep = useCallback((step: StageStep) => {
    handle.current?.send({ kind: 'step', step })
    announce(step.say)
    const effect = step.kind === 'highlight' ? (ticked.current ? undefined : 'tick') : STEP_SOUND[step.kind]
    if (step.kind === 'highlight') ticked.current = true
    if (effect) sound(effect)
    setShown((s) => {
      if (!s) return s
      switch (step.kind) {
        case 'highlight':
          return { ...s, line: step.line }
        case 'hitBug':
          return { ...s, bugHp: Math.max(0, s.bugHp - step.amount) }
        case 'healBug':
          return { ...s, bugHp: s.bugHp + step.amount }
        case 'hitPlayer':
          return { ...s, playerHp: Math.max(0, s.playerHp - step.amount) }
        case 'plate':
          return { ...s, plates: step.plates }
        case 'topple':
          return { ...s, plates: 0 }
        case 'closed':
          return { ...s, plates: 0 }
        default:
          return s
      }
    })
  }, [sound])

  // Ends the playback: the real turn is sent to the game flow and the screen shows its result.
  const onDone = useCallback(() => {
    setShown(null)
    setSteps([])
    dispatch({ type: 'endTurn' })
  }, [dispatch])

  const { playing, skip } = usePlayback(steps, onStep, onDone)

  // Skips the playback and notes when, so the same press does nothing else.
  const skipNow = useCallback(() => {
    skippedAt.current = performance.now()
    skip()
  }, [skip])

  // Says whether input should be ignored: a turn is playing, or this press just skipped one.
  const locked = useCallback(() => playing || performance.now() - skippedAt.current < SKIP_GUARD_MS, [playing])

  // Plays a card, or says why it cannot be played.
  const play = useCallback(
    (card: Card) => {
      if (locked()) return
      if (card.cost > fight.player.compute) return announce(`Needs ${card.cost} Compute.`)
      dispatch({ type: 'playCard', uid: card.uid })
      sound('cardPlayed')
      announce(`Played ${cardFace(card).code}.`)
    },
    [locked, fight.player.compute, dispatch, sound],
  )

  // Previews this turn with the same rules End turn uses: the lines a raise would keep from running, and whether the bug will be interrupted.
  const shoved = fight.effects.shove
  const strike = fight.effects.strike
  const preview = useMemo(() => fightAfterTurn(state)?.log.slice(fight.log.length) ?? [], [state, fight.log.length])
  const unreached = useMemo(() => preview.flatMap((e) => (e.kind === 'unreached' ? [e.cardUid] : [])), [preview])
  const interrupting = preview.some((e) => e.kind === 'interrupted')
  const lines = useMemo(() => programLines(fight.program, { shove: shoved, strike, unreached }), [fight.program, shoved, strike, unreached])

  const lastCard = fight.program[fight.program.length - 1] ?? null
  const lastCode = lastCard && takeBackCode(lastCard, lines)

  // Takes back the last program card.
  const takeBack = useCallback(() => {
    if (locked() || !lastCard) return
    dispatch({ type: 'takeBack', uid: lastCard.uid })
    announce(`Took back ${lastCode}.`)
  }, [locked, lastCard, lastCode, dispatch])

  // Starts the End turn playback, or skips it if one is playing.
  const endTurn = useCallback(() => {
    if (playing) return skipNow()
    if (locked()) return
    const after = fightAfterTurn(state)
    if (!after) return
    const turnSteps = stageScript(after.log.slice(fight.log.length), lines, bug.name, { reducedMotion })
    if (turnSteps.length === 0) return dispatch({ type: 'endTurn' })
    setShown({ bugHp: fight.bug.hp, playerHp: fight.player.hp, plates: fight.player.plates, line: null })
    ticked.current = false
    setSteps(turnSteps)
  }, [playing, skipNow, locked, state, fight, lines, bug.name, reducedMotion, dispatch])

  // Listens for keys: any key or tap skips a playing turn; otherwise 1 to 9 play a card and Backspace takes one back.
  useEffect(() => {
    // Handles one key press on the fight screen.
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (playing) return skipNow()
      if (/^[1-9]$/.test(e.key)) {
        const card = fight.hand[Number(e.key) - 1]
        if (card) {
          e.preventDefault()
          play(card)
        }
      } else if (e.key === 'Backspace' && lastCard) {
        e.preventDefault()
        takeBack()
      }
    }
    // Skips a playing turn on any tap.
    const onPointer = () => {
      if (playing) skipNow()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [playing, skipNow, fight.hand, play, lastCard, takeBack])

  // After each new turn, puts focus on the first card that can be played, or on End turn.
  useEffect(() => {
    if (fight.turn === 1) return
    const row = handRow.current
    const target = row?.querySelector<HTMLElement>('.card[data-playable="true"]') ?? row?.querySelector<HTMLElement>('.end-turn')
    target?.focus()
  }, [fight.turn])

  // Reads out an armed null pointer at the start of the turn it hits, since the warning is above the card that takes focus.
  const nullPointed = fight.effects.nullPoint
  useEffect(() => {
    if (nullPointed) announce(NULL_POINT_WARNING)
  }, [fight.turn, nullPointed])

  // Reads out an armed Vanish at the start of the turn it hits, since the warning is above the card that takes focus.
  const vanished = fight.effects.vanish
  useEffect(() => {
    if (vanished) announce(VANISH_WARNING)
  }, [fight.turn, vanished])

  // Reads out an armed shove at the start of the turn it hits, since the bug's header already shows its next move.
  useEffect(() => {
    if (shoved) announce(SHOVE_WARNING)
  }, [fight.turn, shoved])

  const anyPlayable = fight.hand.some((c) => c.cost <= fight.player.compute)
  const linter = !state.tutorial && (state.run?.perks.includes('linter') ?? false)
  const moves = upcomingIntents(fight, LINTER_MOVES)
  const intent = moves[0]

  const noteKey = !state.tutorial || state.roomId === null ? null : state.roomId === 'tut-moth' ? mothNoteKey(fight.turn > 1 || fight.program.length > 0) : state.roomId

  return (
    <div className="fight" data-playing={playing || undefined}>
      <div className="fight-bug">
        <BugHeader
          name={bug.name}
          hp={shown?.bugHp ?? fight.bug.hp}
          maxHp={fight.bug.maxHp}
          turn={fight.turn}
          intent={intent}
          intentText={interrupting ? INTERRUPTED_TEXT : intent.kind === 'topple' ? toppleText(fight) : (bug.intentText[intent.kind] ?? '')}
          interrupted={interrupting}
          after={linter ? afterMove(bug, moves, interrupting) : undefined}
        />
        {noteKey && <DevNote key={noteKey} roomId={noteKey} />}
      </div>
      <div className="arena" ref={arenaBox} aria-hidden="true" />
      <section className="you" aria-label="You">
        <h2 className="you-name">You</h2>
        <p className="hp-line">
          <span>
            HP {shown?.playerHp ?? fight.player.hp} of {fight.player.maxHp}
          </span>
          <HpBar hp={shown?.playerHp ?? fight.player.hp} maxHp={fight.player.maxHp} />
        </p>
        <p className="compute">
          Compute {fight.player.compute} of {COMPUTE_PER_TURN}
        </p>
        {fight.player.shield > 0 && <p>Shield {fight.player.shield}</p>}
        <PlatePile plates={shown?.plates ?? fight.player.plates} />
        <p className="meta">
          Draw pile {fight.draw.length}, discards {fight.discard.length}
        </p>
      </section>
      <ProgramPanel
        lines={lines}
        current={shown?.line ?? null}
        takeBackCode={lastCode}
        playing={playing}
        nullPointed={nullPointed}
        vanished={vanished}
        onTakeBack={takeBack}
      />
      <div className="fight-hand" ref={handRow}>
        {state.notes.includes('reshuffled') && <StickyNote tone="info">{RESHUFFLED_NOTE}</StickyNote>}
        <Hand
          cards={fight.hand}
          compute={fight.player.compute}
          hits={fight.hits}
          jumbled={fight.effects.jumbled}
          playing={playing}
          endTurnAccent={!anyPlayable && !playing}
          onPlay={play}
          onEndTurn={endTurn}
        />
      </div>
    </div>
  )
}
