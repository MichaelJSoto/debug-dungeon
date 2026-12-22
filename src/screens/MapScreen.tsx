/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.7
 * Intent: The floor map: which floor it is, where the player has been, which rooms they can enter next, their HP, Bug Bounty and deck.
 * Decision: The lines are a picture, but every room is a real button placed over it, named in words with "next" or "done", so keyboard, touch and screen readers get the same map. Only the rooms ahead are enabled and they form one tab stop; the arrow keys move between them and the focused one is the single accent, so the thing to press next is always the thing in focus. On the tutorial's first map the senior dev note sits under the header. A shuffled run's heading names its floor, "Floor 1 map" or "Floor 2 map", so the floor is the first thing a screen reader hears when focus lands there, after the walk down too; the tutorial has one floor and keeps "The floor map". The boss room shows the boss that waits in it, the Hydra's icon on floor 2 and the bomb on floor 1. Version 1.6 (stage 5, Task 8): floor 3's map is headed "Floor 3 map" by the same rule, and its boss room shows the Memory Leak's icon, so each floor's boss room draws its own boss. Version 1.7 (stage 6, Task 11): the screen audit's map findings. Only a lone room ahead takes the accent; with a choice, none does and every open room wears the same solid, thicker ink edge, so the map never seems to recommend one, and the open rooms are one tab stop as before. The arrow keys move through the rooms ahead in the order they sit on the board, left to right. On arrival the room to play next is scrolled into view (nearest edge, instantly under reduced motion) once the heading has focus, which stays there. The mystery room shows its question mark icon and the word Mystery like every other room, and a typed room's word is Code. A quiet Settings button beside Deck opens the title's own settings in place of the board, so the text size can change mid-run; Done comes back to the map with focus on Settings.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { useGame } from '../app/GameProvider.tsx'
import type { Room } from '../core/floor.ts'
import { reachable } from '../game/flow.ts'
import { Button } from '../ui/Button.tsx'
import { CardFace } from '../ui/CardFace.tsx'
import { ROOM_WORDS, layoutMap } from './map/layoutMap.ts'
import type { MapSpot } from './map/layoutMap.ts'
import { mapLines } from './map/mapLines.ts'
import { DoneMark, RoomIcon } from './map/RoomIcon.tsx'
import { SettingsPanel } from './SettingsPanel.tsx'
import { DevNote } from './tutorial/DevNote.tsx'

/** The boss icon each floor's boss room draws; a boss not listed draws the plain boss icon, the Logic Bomb's bomb. */
const BOSS_ICONS: Partial<Record<NonNullable<Room['bugId']>, 'hydra' | 'leak'>> = { spaghettiHydra: 'hydra', memoryLeak: 'leak' }

/** Keys that move focus to the next room ahead, and to the one before. */
const FORWARD_KEYS = ['ArrowRight', 'ArrowDown']
const BACK_KEYS = ['ArrowLeft', 'ArrowUp']

// Shows one room's button: its icon and word, a check once cleared, and "next" or "done" for screen readers. Only the one room the player can enter next takes the accent; with a choice of rooms none does, and every open room has the same thick ink edge, so the map never seems to recommend one.
function RoomButton(props: {
  spot: MapSpot
  room: Room
  open: boolean
  only: boolean
  done: boolean
  active: boolean
  onEnter: () => void
  onFocus: () => void
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void
}) {
  const { spot, room, open, only, done, active } = props
  const state = open ? ', next' : done ? ', done' : ''
  return (
    <Button
      variant={open && only ? 'accent' : 'plain'}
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
      <span className="room-word">{ROOM_WORDS[room.kind]}</span> <span className="visually-hidden">room{state}</span>
      {done && <DoneMark />}
    </Button>
  )
}

// Shows the deck button, with whatever sits beside it on its row, and when open, every card in the deck in words, under that row at the map's full width.
function DeckList({ beside }: { beside?: ReactNode }) {
  const { state } = useGame()
  const [open, setOpen] = useState(false)
  const listId = useId()
  const deck = state.run!.deck
  return (
    <div className="deck">
      <div className="deck-row">
        <Button variant="plain" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}>
          Deck, {deck.length} cards
        </Button>
        {beside}
      </div>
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
  const spots = useMemo(() => layoutMap(floor), [floor])
  const open = reachable(state)
  // The rooms ahead in the order they sit on the board, left to right, so the arrow keys move the way the eye does.
  const ahead = spots
    .filter((spot) => open.includes(spot.id))
    .sort((a, b) => a.x - b.x)
    .map((spot) => spot.id)
  const [activeId, setActiveId] = useState<string | null>(null)
  const active = activeId !== null && ahead.includes(activeId) ? activeId : (ahead[0] ?? null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const board = useRef<HTMLDivElement>(null)

  const lines = useMemo(() => mapLines(floor, spots, state.visited, state.roomId), [floor, spots, state.visited, state.roomId])
  const rows = Math.max(...spots.map((s) => s.row)) + 1

  // Brings the room to play next into view on arrival, once the screen has drawn and its heading has focus, which stays on the heading; instantly under reduced motion.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const room = board.current?.querySelector<HTMLElement>('.room[tabindex="0"]')
      const reduced = document.documentElement.dataset.motion === 'reduced'
      room?.scrollIntoView?.({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  // Closes the settings, handing focus first to the button that opened them, which stays in the header, so focus never drops to the page as the panel goes.
  function closeSettings() {
    settingsButton.current?.focus()
    setSettingsOpen(false)
  }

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
        <DeckList
          beside={
            <Button ref={settingsButton} variant="quiet" onClick={() => setSettingsOpen(true)}>
              Settings
            </Button>
          }
        />
      </header>
      {settingsOpen ? (
        <SettingsPanel onDone={closeSettings} />
      ) : (
        <>
          {state.tutorial && state.visited.length === 0 && <DevNote roomId="map-first" />}
          <div ref={board} className="map-board" style={{ ['--rows' as string]: rows }}>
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
                    only={ahead.length === 1}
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
        </>
      )}
    </div>
  )
}
