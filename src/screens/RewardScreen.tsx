/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.5
 * Intent: The card reward after a fight: pick one of three cards to add to the deck, or upgrade a card already in it, or skip.
 * Decision: Picking a card only marks it (aria-pressed), so a stray tap never changes the deck; the confirm button then appears as the one accent, worded for what it does (Add to deck or Upgrade card). Before a pick there is no accent at all, since nothing is the obvious next press. Skip is quiet, a side path. It plays no sound on arrival: the bug report before it already played the fight won flourish. Version 1.4 (stage 6, Task 11): picking an offered card closes the upgrade list, so Add to deck appears right under the offers; with the list left open it appeared below the whole upgrade grid, off a phone's screen, and the tap looked like it did nothing. Picking an upgrade keeps the list open, where Upgrade card sits right under it. Version 1.5 (stage 6, Task 11): the open upgrade list has a visible heading, Pick a card to upgrade, so its cards no longer read as more offers.
 */
import { useState } from 'react'
import { useGame } from '../app/GameProvider.tsx'
import { upgradedEffect } from '../core/cardText.ts'
import { upgradeable } from '../core/rewards.ts'
import { Button } from '../ui/Button.tsx'
import { CardFace } from '../ui/CardFace.tsx'
import { announce } from '../ui/LiveRegion.tsx'

/** What the player has picked so far. */
type Pick = { card: string } | { upgrade: string } | null

// Renders the reward pick.
export function RewardScreen() {
  const { state, dispatch } = useGame()
  const run = state.run!
  const [pick, setPick] = useState<Pick>(null)
  const [upgrading, setUpgrading] = useState(false)
  const canUpgrade = upgradeable(run.deck)

  // Marks one card as the pick, or clears the pick when it is pressed again; picking an offered card closes the upgrade list, so its confirm sits right under the offers.
  function choose(next: NonNullable<Pick>) {
    const same = pick !== null && JSON.stringify(pick) === JSON.stringify(next)
    setPick(same ? null : next)
    if (!same && 'card' in next) setUpgrading(false)
  }

  // Confirms the pick and goes back to the map.
  function confirm() {
    if (pick === null) return
    announce('card' in pick ? 'Card added to your deck.' : 'Card upgraded.')
    dispatch({ type: 'chooseReward', pick })
  }

  return (
    <div className="between">
      <header className="between-header">
        <h1 id="screen-heading" tabIndex={-1}>
          Pick a card
        </h1>
        <p className="lede">Add one card to your deck, or upgrade one you already have.</p>
        <p className="between-numbers">Bug Bounty {run.bounty}</p>
      </header>
      <div className="card-grid" role="group" aria-label="Cards on offer">
        {state.offers.map((card) => (
          <CardFace key={card.uid} card={card} pressed={pick !== null && 'card' in pick && pick.card === card.uid} onPress={() => choose({ card: card.uid })} />
        ))}
      </div>
      {canUpgrade.length > 0 && (
        <div className="between-section">
          <Button variant="plain" aria-expanded={upgrading} onClick={() => setUpgrading((v) => !v)}>
            Upgrade a card instead
          </Button>
          {upgrading && <h2>Pick a card to upgrade</h2>}
          {upgrading && (
            <div className="card-grid" role="group" aria-label="Cards you can upgrade">
              {canUpgrade.map((card) => (
                <CardFace
                  key={card.uid}
                  card={card}
                  upgradeTo={upgradedEffect(card)}
                  note="Upgrade free"
                  pressed={pick !== null && 'upgrade' in pick && pick.upgrade === card.uid}
                  onPress={() => choose({ upgrade: card.uid })}
                />
              ))}
            </div>
          )}
        </div>
      )}
      <div className="actions">
        {pick !== null && (
          <Button variant="accent" onClick={confirm}>
            {'card' in pick ? 'Add to deck' : 'Upgrade card'}
          </Button>
        )}
        <Button variant="quiet" onClick={() => dispatch({ type: 'chooseReward', pick: 'skip' })}>
          Skip
        </Button>
      </div>
    </div>
  )
}
