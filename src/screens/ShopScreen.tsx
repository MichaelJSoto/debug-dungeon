/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: The shop: three cards for sale, upgrading a deck card, removing a deck card, and Leave.
 * Decision: Everything for sale stays in view even when the player can't afford it; those cards stay focusable with aria-disabled and say "Needs 20 Bug Bounty", so the price and the gap are read, not guessed from a grey look. Upgrade and remove open one list at a time, and each card in it says its price. The last card can't be removed, and the shop says why in words. Leave is the one accent, since buying is optional. A purchase plays the coin tick once, where the Bug Bounty is spent; a refused one plays nothing.
 */
import { useState } from 'react'
import { useGame } from '../app/GameProvider.tsx'
import { useSound } from '../app/SoundProvider.tsx'
import type { Card } from '../core/cards.ts'
import { cardFace, upgradedEffect } from '../core/cardText.ts'
import { SHOP_PRICES, upgradeable } from '../core/rewards.ts'
import { Button } from '../ui/Button.tsx'
import { CardFace } from '../ui/CardFace.tsx'
import { announce } from '../ui/LiveRegion.tsx'

/** Which deck list is open. */
type Panel = 'upgrade' | 'remove' | null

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
  const canUpgrade = upgradeable(run.deck)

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
