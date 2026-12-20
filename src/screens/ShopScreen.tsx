/*
 * Programmer: Michael Soto
 * Date: 2026-12-20
 * Version: 1.5
 * Intent: The shop: three cards for sale, upgrading a deck card, removing a deck card, and Leave.
 * Decision: Everything for sale stays in view even when the player can't afford it; those cards stay focusable with aria-disabled and say "Needs 20 Bug Bounty", so the price and the gap are read, not guessed from a grey look. Upgrade and remove open one list at a time, and each card in it says its price. The last card can't be removed, and the shop says why in words. Leave is the one accent, since buying is optional. A purchase plays the coin tick once, where the Bug Bounty is spent; a refused one plays nothing. Version 1.3 (stage 5, Task 10): the shop sells the Rubber Duck in a row of its own between the cards and the deck changes: the Duck's sketch, what it does, how many the run carries and Buy, a plain button so Leave keeps the accent. Short of Bug Bounty, Buy stays in view and focusable, off, with what it needs on its own row, as the full hint does; at three ducks the row says "Your desk only fits three ducks." in place of Buy. The row is a section on the page, never a card in a card. The sketch is decoration and loads lazily with Rough.js, so the shop's own part stays small; a box of its size holds its place, and a sketch that fails to load just leaves the box, since the words carry the row. Version 1.4 (stage 5, final fix): buying the third duck takes Buy away, so focus moves to the desk-full line in its place (focusable from code only), and never drops to the page. The pitch says the Duck explains the line that broke or the first test you missed, since a run that only failed a test has no broken line. Version 1.5 (stage 5 leftovers): the pitch adds the rule you didn't follow, since a round can fail on a rule alone (such as using a with block) and the Duck's note explains that rule.
 */
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useGame } from '../app/GameProvider.tsx'
import { useSound } from '../app/SoundProvider.tsx'
import type { Card } from '../core/cards.ts'
import { cardFace, upgradedEffect } from '../core/cardText.ts'
import { DUCK_PRICE, MAX_DUCKS, SHOP_PRICES, upgradeable } from '../core/rewards.ts'
import { Button } from '../ui/Button.tsx'
import { CardFace } from '../ui/CardFace.tsx'
import { announce } from '../ui/LiveRegion.tsx'
import { LoadBoundary } from '../ui/LoadBoundary.tsx'

/** Which deck list is open. */
type Panel = 'upgrade' | 'remove' | null

/** What the shop says in place of Buy when the run carries the most ducks it can. */
export const DESK_FULL = 'Your desk only fits three ducks.'

/** What the Rubber Duck does, in the shop's words. */
export const DUCK_PITCH = "Explains a failed run in a typed room: the line that broke, the first test you missed or the rule you didn't follow, and what it means."

/** The Duck's sketch, loaded with Rough.js only when the shop opens. */
const DuckSketch = lazy(() => import('./typed/DuckSketch.tsx').then((m) => ({ default: m.DuckSketch })))

/** What the shop says when only one card is left. */
export const LAST_CARD_NOTE = "You can't remove your last card. Every program needs at least one line."

// Gives a card's price line, or what it needs when the player is short.
function priceWords(verb: string, price: number, bounty: number): { note?: string; reason?: string } {
  return bounty >= price ? { note: `${verb} for ${price} Bug Bounty` } : { reason: `Needs ${price} Bug Bounty` }
}

// Renders the shop.
export function ShopScreen() {
  const { state, dispatch } = useGame()
  const sound = useSound()
  const run = state.run!
  const [panel, setPanel] = useState<Panel>(null)
  const deskFull = useRef<HTMLParagraphElement>(null)
  const focusDeskFull = useRef(false)
  const canUpgrade = upgradeable(run.deck)

  // Moves focus to the desk-full line once a purchase has filled the desk, since the Buy button that had focus is gone.
  useEffect(() => {
    if (focusDeskFull.current && run.ducks >= MAX_DUCKS) {
      focusDeskFull.current = false
      deskFull.current?.focus()
    }
  }, [run.ducks])

  // Opens a deck list, or closes it when it is already open.
  function toggle(next: Panel) {
    setPanel((open) => (open === next ? null : next))
  }

  // Sends one purchase if the player can afford it, and says what happened.
  function spend(card: Card, price: number, buy: { card: string } | { upgrade: string } | { remove: string }, done: string) {
    if (run.bounty < price) {
      announce(`Needs ${price} Bug Bounty. You have ${run.bounty}.`)
      return
    }
    dispatch({ type: 'shop', buy })
    sound('spend')
    announce(`${done} ${cardFace(card).code}. Bug Bounty ${run.bounty - price}.`)
  }

  // Buys a Rubber Duck if the player can afford it, and says what happened.
  function buyDuck() {
    if (run.bounty < DUCK_PRICE) {
      announce(`Needs ${DUCK_PRICE} Bug Bounty. You have ${run.bounty}.`)
      return
    }
    focusDeskFull.current = run.ducks + 1 >= MAX_DUCKS
    dispatch({ type: 'shop', buy: { duck: true } })
    sound('spend')
    announce(`Bought a rubber duck. You carry ${run.ducks + 1}. Bug Bounty ${run.bounty - DUCK_PRICE}.`)
  }

  const duckShort = run.bounty < DUCK_PRICE
  const sketchBox = <span className="duck-shelf-wait" aria-hidden="true" />

  return (
    <div className="between">
      <header className="between-header">
        <h1 id="screen-heading" tabIndex={-1}>
          Shop
        </h1>
        <p className="lede">Spend Bug Bounty on your deck, or keep it for later.</p>
        <p className="between-numbers">Bug Bounty {run.bounty}</p>
      </header>

      <section className="between-section" aria-labelledby="for-sale">
        <h2 id="for-sale">Cards for sale</h2>
        {state.offers.length === 0 ? (
          <p>Sold out.</p>
        ) : (
          <div className="card-grid" role="group" aria-label="Cards for sale">
            {state.offers.map((card) => (
              <CardFace
                key={card.uid}
                card={card}
                disabled={run.bounty < SHOP_PRICES.card}
                {...priceWords('Buy', SHOP_PRICES.card, run.bounty)}
                onPress={() => spend(card, SHOP_PRICES.card, { card: card.uid }, 'Bought')}
              />
            ))}
          </div>
        )}
      </section>

      <section className="between-section" aria-labelledby="duck-for-sale">
        <h2 id="duck-for-sale">Rubber Duck</h2>
        <div className="duck-shelf">
          <LoadBoundary fallback={sketchBox} crashed={sketchBox} onError={() => undefined}>
            <Suspense fallback={sketchBox}>
              <DuckSketch />
            </Suspense>
          </LoadBoundary>
          <div className="duck-shelf-words">
            <p>{DUCK_PITCH}</p>
            <p className="between-numbers">You carry {run.ducks}.</p>
          </div>
        </div>
        {run.ducks >= MAX_DUCKS ? (
          <p ref={deskFull} tabIndex={-1}>
            {DESK_FULL}
          </p>
        ) : (
          <div className="actions">
            <Button variant="plain" aria-disabled={duckShort || undefined} onClick={buyDuck}>
              {duckShort ? (
                <>
                  Buy a duck <span className="hint-needs">Needs {DUCK_PRICE} Bug Bounty</span>
                </>
              ) : (
                `Buy for ${DUCK_PRICE} Bug Bounty`
              )}
            </Button>
          </div>
        )}
      </section>

      <section className="between-section" aria-label="Change your deck">
        <div className="actions">
          <Button variant="plain" aria-expanded={panel === 'upgrade'} onClick={() => toggle('upgrade')}>
            Upgrade a card ({SHOP_PRICES.upgrade})
          </Button>
          <Button variant="plain" aria-expanded={panel === 'remove'} onClick={() => toggle('remove')}>
            Remove a card ({SHOP_PRICES.remove})
          </Button>
        </div>
        {panel === 'upgrade' &&
          (canUpgrade.length === 0 ? (
            <p>Every card that has an upgrade already has it.</p>
          ) : (
            <div className="card-grid" role="group" aria-label="Cards you can upgrade">
              {canUpgrade.map((card) => (
                <CardFace
                  key={card.uid}
                  card={card}
                  disabled={run.bounty < SHOP_PRICES.upgrade}
                  upgradeTo={upgradedEffect(card)}
                  {...priceWords('Upgrade', SHOP_PRICES.upgrade, run.bounty)}
                  onPress={() => spend(card, SHOP_PRICES.upgrade, { upgrade: card.uid }, 'Upgraded')}
                />
              ))}
            </div>
          ))}
        {panel === 'remove' &&
          (run.deck.length <= 1 ? (
            <p>{LAST_CARD_NOTE}</p>
          ) : (
            <div className="card-grid" role="group" aria-label="Cards you can remove">
              {run.deck.map((card) => (
                <CardFace
                  key={card.uid}
                  card={card}
                  disabled={run.bounty < SHOP_PRICES.remove}
                  {...priceWords('Remove', SHOP_PRICES.remove, run.bounty)}
                  onPress={() => spend(card, SHOP_PRICES.remove, { remove: card.uid }, 'Removed')}
                />
              ))}
            </div>
          ))}
      </section>

      <div className="actions">
        <Button variant="accent" onClick={() => dispatch({ type: 'continue' })}>
          Leave
        </Button>
      </div>
    </div>
  )
}
