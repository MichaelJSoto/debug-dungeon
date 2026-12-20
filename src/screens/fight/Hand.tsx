/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.5
 * Intent: The hand of cards along the bottom of the fight screen, with End turn at its right end.
 * Decision: Every card is a real button whose name comes from its own visible text plus a hidden line with the cost, so voice control users can say what they see and it matches the card's label, so it works by tap, click, Enter and the number keys. A card the player cannot afford stays focusable and its name ends with why, instead of going grey and silent. A jumbled card's effect line says it does nothing this turn. Cards are drawn by the shared CardFace, which sets each card's 44 px floor inline from the design tokens so no style sheet can shrink it. End turn sits in its own small bar, which a phone pins to the bottom of the screen, so ending a turn never needs a scroll. Each card gets this turn's hits count, so for h in hits shows how many times it will run. Version 1.5 (stage 5): each card also gets how many other cards share the hand, so the hand comprehension shows what it would deal if played now.
 */
import type { Card } from '../../core/cards.ts'
import { Button } from '../../ui/Button.tsx'
import { CardFace } from '../../ui/CardFace.tsx'

/** What a jumbled card shows and says in place of its effect. */
export const JUMBLED_LABEL = 'Jumbled by slime: does nothing this turn.'

// Renders one hand card as a button: the shared card face with its number key, jumbled words and what it needs.
function HandCard(props: { card: Card; index: number; compute: number; hits: number; handLeft: number; jumbled: boolean; playing: boolean; onPlay: (card: Card) => void }) {
  const affordable = props.card.cost <= props.compute
  return (
    <CardFace
      card={props.card}
      hits={props.hits}
      handLeft={props.handLeft}
      onPress={() => props.onPlay(props.card)}
      disabled={!affordable || props.playing}
      keyHint={props.index < 9 ? String(props.index + 1) : undefined}
      effectText={props.jumbled ? JUMBLED_LABEL : undefined}
      reason={affordable ? undefined : `Needs ${props.card.cost} Compute`}
      dataAttrs={{ 'data-playable': affordable && !props.playing, 'data-jumbled': props.jumbled || undefined }}
    />
  )
}

// Renders the hand and the End turn button.
export function Hand(props: {
  cards: Card[]
  compute: number
  /** How many items hits has this turn. */
  hits: number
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
            hits={props.hits}
            handLeft={props.cards.length - 1}
            jumbled={props.jumbled.includes(card.uid)}
            playing={props.playing}
            onPlay={props.onPlay}
          />
        ))}
        {props.cards.length === 0 && <p className="meta">Your hand is empty.</p>}
      </div>
      <div className="end-bar">
        <Button
          className="end-turn"
          variant={props.endTurnAccent ? 'accent' : 'plain'}
          aria-disabled={props.playing || undefined}
          onClick={props.onEndTurn}
        >
          End turn
        </Button>
      </div>
    </div>
  )
}
