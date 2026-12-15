/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: The hand of cards along the bottom of the fight screen, with End turn at its right end.
 * Decision: Every card is a real button named with its full label, so it works by tap, click, Enter and the number keys. A card the player cannot afford stays focusable and says why, instead of going grey and silent. Each card's 44 px floor is set inline from the design tokens so no style sheet can shrink it.
 */
import { useId } from 'react'
import type { Card } from '../../core/cards.ts'
import { cardFace } from '../../core/cardText.ts'
import { Button } from '../../ui/Button.tsx'
import { MIN_TARGET } from '../../ui/tokens.ts'

/** What a jumbled card's name starts with. */
export const JUMBLED_LABEL = 'Jumbled by slime: does nothing this turn.'

// Renders one hand card as a button.
function HandCard(props: { card: Card; index: number; compute: number; jumbled: boolean; playing: boolean; onPlay: (card: Card) => void }) {
  const face = cardFace(props.card)
  const needsId = useId()
  const affordable = props.card.cost <= props.compute
  const key = props.index < 9 ? String(props.index + 1) : undefined
  return (
    <button
      type="button"
      className="card"
      data-playable={affordable && !props.playing}
      data-jumbled={props.jumbled || undefined}
      aria-label={props.jumbled ? `${JUMBLED_LABEL} ${face.label}` : face.label}
      aria-describedby={affordable ? undefined : needsId}
      aria-disabled={!affordable || props.playing || undefined}
      aria-keyshortcuts={key}
      style={{ minWidth: MIN_TARGET, minHeight: MIN_TARGET }}
      onClick={() => props.onPlay(props.card)}
    >
      <span className="card-top">
        <span className="card-cost" aria-hidden="true">
          {props.card.cost}
        </span>
        {key && (
          <kbd className="key-hint" aria-hidden="true">
            {key}
          </kbd>
        )}
      </span>
      <code className="card-code">{face.code}</code>
      <span className="card-effect">{props.jumbled ? 'Jumbled by slime.' : face.effect}</span>
      {!affordable && (
        <span id={needsId} className="card-needs">
          Needs {props.card.cost} Compute
        </span>
      )}
    </button>
  )
}

// Renders the hand and the End turn button.
export function Hand(props: {
  cards: Card[]
  compute: number
  jumbled: string[]
  playing: boolean
  endTurnAccent: boolean
  onPlay: (card: Card) => void
  onEndTurn: () => void
}) {
  return (
    <div className="hand-row">
      <div className="hand" role="group" aria-label="Your hand">
        {props.cards.map((card, i) => (
          <HandCard
            key={card.uid}
            card={card}
            index={i}
            compute={props.compute}
            jumbled={props.jumbled.includes(card.uid)}
            playing={props.playing}
            onPlay={props.onPlay}
          />
        ))}
        {props.cards.length === 0 && <p className="meta">Your hand is empty.</p>}
      </div>
      <Button
        className="end-turn"
        variant={props.endTurnAccent ? 'accent' : 'plain'}
        aria-disabled={props.playing || undefined}
        onClick={props.onEndTurn}
      >
        End turn
      </Button>
    </div>
  )
}
