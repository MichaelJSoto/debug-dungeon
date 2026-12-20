/*
 * Programmer: Michael Soto
 * Date: 2026-12-17
 * Version: 1.6
 * Intent: The floor map: which floor it is, where the player has been, which rooms they can enter next, their HP, Bug Bounty and deck.
 * Decision: The lines are a picture, but every room is a real button placed over it, named in words with "next" or "done", so keyboard, touch and screen readers get the same map. Only the rooms ahead are enabled and they form one tab stop; the arrow keys move between them and the focused one is the single accent, so the thing to press next is always the thing in focus. On the tutorial's first map the senior dev note sits under the header. A shuffled run's heading names its floor, "Floor 1 map" or "Floor 2 map", so the floor is the first thing a screen reader hears when focus lands there, after the walk down too; the tutorial has one floor and keeps "The floor map". The boss room shows the boss that waits in it, the Hydra's icon on floor 2 and the bomb on floor 1. Version 1.6 (stage 5, Task 8): floor 3's map is headed "Floor 3 map" by the same rule, and its boss room shows the Memory Leak's icon, so each floor's boss room draws its own boss.
 */
import { useId, useMemo, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useGame } from '../app/GameProvider.tsx'
import type { Room } from '../core/floor.ts'
import { reachable } from '../game/flow.ts'
import { Button } from '../ui/Button.tsx'
import { CardFace } from '../ui/CardFace.tsx'
import { ROOM_SPOKEN, ROOM_WORDS, layoutMap } from './map/layoutMap.ts'
import type { MapSpot } from './map/layoutMap.ts'
import { mapLines } from './map/mapLines.ts'
import { DoneMark, RoomIcon } from './map/RoomIcon.tsx'
import { DevNote } from './tutorial/DevNote.tsx'

/** The boss icon each floor's boss room draws; a boss not listed draws the plain boss icon, the Logic Bomb's bomb. */
const BOSS_ICONS: Partial<Record<NonNullable<Room['bugId']>, 'hydra' | 'leak'>> = { spaghettiHydra: 'hydra', memoryLeak: 'leak' }

/** Keys that move focus to the next room ahead, and to the one before. */
const FORWARD_KEYS = ['ArrowRight', 'ArrowDown']
const BACK_KEYS = ['ArrowLeft', 'ArrowUp']

// Shows one room's button: its icon and word, a check once cleared, and "next" or "done" for screen readers.
function RoomButton(props: {
  spot: MapSpot
  room: Room
  open: boolean
  done: boolean
  active: boolean
  onEnter: () => void
  onFocus: () => void
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void
}) {
  const { spot, room, open, done, active } = props
  const hidden = room.kind === 'mystery' && !done
  const word = room.kind === 'mystery' && done ? ROOM_SPOKEN.mystery : ROOM_WORDS[room.kind]
  const state = open ? ', next' : done ? ', done' : ''
  return (
    <Button
      variant={open && active ? 'accent' : 'plain'}
      className="room"
      data-room={room.id}
      data-kind={room.kind}
      data-state={open ? 'next' : done ? 'done' : 'later'}
      style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
      disabled={!open}
      tabIndex={open && active ? 0 : -1}
      onClick={props.onEnter}
      onFocus={props.onFocus}
      onKeyDown={props.onKeyDown}
    >
      <RoomIcon kind={(room.kind === 'boss' && room.bugId && BOSS_ICONS[room.bugId]) || room.kind} />
      {hidden ? (
        <>
          <span className="room-word" aria-hidden="true">
            ?
          </span>
          <span className="visually-hidden">Mystery room{state}</span>
        </>
      ) : (
        <>
          <span className="room-word">{word}</span>{' '}
          <span className="visually-hidden">room{state}</span>
        </>
      )}
      {done && <DoneMark />}
    </Button>
  )
}

// Shows the deck button and, when open, every card in the deck in words.
function DeckList() {
  const { state } = useGame()
  const [open, setOpen] = useState(false)
  const listId = useId()
  const deck = state.run!.deck
  return (
    <div className="deck">
      <Button variant="plain" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}>
        Deck, {deck.length} cards
      </Button>
      {open && (
        <ul id={listId} className="deck-list card-grid" aria-label="Your deck">
          {deck.map((card) => (
            <li key={card.uid}>
              <CardFace card={card} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Renders the floor map for the current run.
export function MapScreen() {
  const { state, dispatch } = useGame()
  const floor = state.floor!
  const run = state.run!
  const ahead = reachable(state)
  const [activeId, setActiveId] = useState<string | null>(null)
  const active = activeId !== null && ahead.includes(activeId) ? activeId : (ahead[0] ?? null)

  const spots = useMemo(() => layoutMap(floor), [floor])
  const lines = useMemo(() => mapLines(floor, spots, state.visited, state.roomId), [floor, spots, state.visited, state.roomId])
  const rows = Math.max(...spots.map((s) => s.row)) + 1

  // Moves focus around the rooms ahead with the arrow keys, wrapping at either end.
  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, id: string) {
    const step = FORWARD_KEYS.includes(e.key) ? 1 : BACK_KEYS.includes(e.key) ? -1 : 0
    if (step === 0 || ahead.length < 2) return
    e.preventDefault()
    const next = ahead[(ahead.indexOf(id) + step + ahead.length) % ahead.length]
    setActiveId(next)
    e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-room="${next}"]`)?.focus()
  }

  return (
    <div className="map-screen">
      <header className="map-header">
        <h1 id="screen-heading" tabIndex={-1}>
          {state.tutorial ? 'The floor map' : `Floor ${run.floor} map`}
        </h1>
        <p className="lede">
          {state.tutorial ? 'Your first day. Each room leads to the next one.' : 'Pick your next room. The lines show where each room leads.'}
        </p>
        <div className="map-numbers">
          <p className="hp-line">
            HP {run.hp} of {run.maxHp}
          </p>
          <p>Bug Bounty {run.bounty}</p>
        </div>
        <DeckList />
      </header>
      {state.tutorial && state.visited.length === 0 && <DevNote roomId="map-first" />}
      <div className="map-board" style={{ ['--rows' as string]: rows }}>
        <svg className="map-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {lines.map((line) => (
            <path key={`${line.from}>${line.to}`} d={line.d} data-state={line.state} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="map-rooms" role="group" aria-label="Rooms">
          {spots.map((spot) => {
            const room = floor.rooms.find((r) => r.id === spot.id)!
            return (
              <RoomButton
                key={spot.id}
                spot={spot}
                room={room}
                open={ahead.includes(spot.id)}
                done={state.visited.includes(spot.id)}
                active={active === spot.id}
                onEnter={() => dispatch({ type: 'enterRoom', roomId: spot.id })}
                onFocus={() => setActiveId(spot.id)}
                onKeyDown={(e) => onKeyDown(e, spot.id)}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}
