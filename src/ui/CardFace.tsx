/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.7
 * Intent: The one card face shared by the hand, rewards, the shop and the deck list: cost, the card's code, its effect, and an optional line under it such as a price or what the card needs.
 * Decision: A card that can be pressed is a real button whose name is built from its own words (code, a hidden "costs N Compute", then the effect and any extra line), so what a screen reader says always matches what is printed. A card that can't be used now stays focusable with aria-disabled and says why in words, so the reason is never color or a greyed look alone. A card with nothing to press is a plain block for lists. An upgraded card says so in a word on its top line, so the upgrade is seen, not only heard. In an upgrade list the card also says what it will do after the upgrade, right under what it does now, so nobody has to buy one to find out. In a fight the card can print values that change as it goes, such as how many items hits has. Version 1.3 (stage 5): it also takes how many other cards are in the hand, so the hand comprehension prints what it would deal if played now. Version 1.4 (stage 6, Task 11): the code is drawn in pieces, one per word, with a comparison or an assignment and the words on each side of it kept as one piece (bug.hp < 10, x is not None, bug.hp -= fall(3)), so the hand can wrap a card's code only between pieces and never inside a string or an expression. The pieces add no words, so the card's name and its code read exactly as before. Version 1.5 (stage 6, Task 11 fix round 1): the pieces keep a string, a comparison and an assignment whole, but a longer expression with spaces inside it can still wrap at those spaces, as the hand comprehension does between its for and in; the words above now say so. Version 1.6 (stage 6, Task 11): the screen audit found a card's cost and its keyboard key both shown as a bare number in its top row. The key now reads Key 1 in the soft ink, with only the number boxed, so it never reads as a second price. Version 1.7 (stage 7): a picked card says Picked on its top line, so the pick is in words and not only a thicker outline.
 */
import { Fragment } from 'react'
import type { ReactNode } from 'react'
import type { Card } from '../core/cards.ts'
import { cardFace } from '../core/cardText.ts'
import { MIN_TARGET } from './tokens.ts'

/** What a card face shows and does. */
export interface CardFaceProps {
  card: Card
  /** Makes the card a button that calls this when pressed. */
  onPress?: () => void
  /** Keeps the card in view and focusable but refuses the press. */
  disabled?: boolean
  /** Why the card can't be used, in words, shown in bold under the effect. */
  reason?: string
  /** For an upgrade list: what the card will do once upgraded. */
  upgradeTo?: string
  /** A line under the effect when the card can be used, such as its price. */
  note?: string
  /** For a pick among cards: whether this one is picked. */
  pressed?: boolean
  /** Words that replace the effect, such as a jumbled card's. */
  effectText?: string
  /** How many items hits has this turn, so for h in hits prints the current count; left out outside a fight. */
  hits?: number
  /** How many other cards share the hand with this one, so the hand comprehension prints what it would deal now; left out outside a fight. */
  handLeft?: number
  /** A key hint shown in the corner, such as the hand's number keys. */
  keyHint?: string
  /** Extra data attributes and classes the hand uses. */
  className?: string
  dataAttrs?: Record<`data-${string}`, string | boolean | undefined>
}

/** Words that join the words on each side of them into one piece of a card's code. */
const JOINERS = new Set(['<', '>', '<=', '>=', '==', '!=', '=', '-=', '+=', 'is', 'not'])

// Splits a card's code into the pieces it may wrap between: each word, with a comparison or assignment and the words on each side of it joined into one. Only those are kept whole; any other space is a place to wrap, even inside a longer expression such as the hand comprehension.
export function codeChunks(code: string): string[] {
  const chunks: string[] = []
  let joinNext = false
  for (const word of code.split(' ')) {
    if (JOINERS.has(word) && chunks.length > 0) {
      chunks[chunks.length - 1] += ` ${word}`
      joinNext = true
    } else if (joinNext) {
      chunks[chunks.length - 1] += ` ${word}`
      joinNext = JOINERS.has(word)
    } else {
      chunks.push(word)
    }
  }
  return chunks
}

// Renders a card's code as its pieces, with a plain space between them where a line may wrap.
function CodePieces({ code }: { code: string }) {
  return (
    <>
      {codeChunks(code).map((chunk, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="code-chunk">{chunk}</span>
        </Fragment>
      ))}
    </>
  )
}

// Renders the words of a card: its cost, whether it is upgraded or picked, and its key hint on top, then code, spoken cost, effect, what an upgrade changes, and any note or reason.
function Face({ card, effectText, keyHint, upgradeTo, reason, note, pressed, hits, handLeft }: Pick<CardFaceProps, 'card' | 'effectText' | 'keyHint' | 'upgradeTo' | 'reason' | 'note' | 'pressed' | 'hits' | 'handLeft'>) {
  const face = cardFace(card, { hits, handLeft })
  const extra: ReactNode = reason ?? note
  return (
    <>
      <span className="card-top" aria-hidden="true">
        <span className="card-cost">{card.cost}</span>
        {card.upgraded && <span className="card-upgraded">Upgraded</span>}
        {pressed && <span className="card-upgraded">Picked</span>}
        {keyHint && (
          <span className="key-hint">
            Key <kbd>{keyHint}</kbd>
          </span>
        )}
      </span>
      <code className="card-code">
        <CodePieces code={face.code} />
      </code>
      <span className="visually-hidden">{face.spoken}</span>{' '}
      <span className="card-effect">{effectText ?? face.effect}</span>
      {upgradeTo !== undefined && (
        <>
          {' '}
          <span className="card-upgrade">
            <strong>After upgrade:</strong> {upgradeTo}
          </span>
        </>
      )}
      {extra !== undefined && (
        <>
          {' '}
          <span className={reason !== undefined ? 'card-needs' : 'card-note'}>{extra}</span>
        </>
      )}
    </>
  )
}

// Renders a card as a button when it can be pressed, or as a plain block for a list.
export function CardFace(props: CardFaceProps) {
  const { onPress, disabled, pressed, className, dataAttrs } = props
  const classes = ['card', className].filter(Boolean).join(' ')
  if (onPress === undefined) {
    return (
      <div className={classes} data-static="true" {...dataAttrs}>
        <Face {...props} />
      </div>
    )
  }
  return (
    <button
      type="button"
      className={classes}
      aria-disabled={disabled || undefined}
      aria-pressed={pressed}
      aria-keyshortcuts={props.keyHint}
      style={{ minWidth: MIN_TARGET, minHeight: MIN_TARGET }}
      onClick={onPress}
      {...dataAttrs}
    >
      <Face {...props} />
    </button>
  )
}
