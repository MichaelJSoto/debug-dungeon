/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.9
 * Intent: The Repo, the office between runs: the bank, the perk shelf (each perk's name, words, price and Buy, or Owned) and a reference card for every concept tier, proved ones with a short Python example and the rest as dashed outlines naming the bug that proves them.
 * Decision: Two sections on one page, laid straight on the page with no sheet around them, so a reference card is never a card inside a card; the shelf is a list of rows split by dashed rules rather than boxes for the same reason. Back is the one accent, as Leave is in the shop, since buying is optional, and every Buy is plain. An owned perk shows only Owned, since its price no longer matters, and the reference section says how many of the seven tiers are proved, so progress reads at a glance. While a run is on the go every Buy is off and the fixed note says why, because the run log only replays while the bank is what it was when the run started (spec call 13). A short bank is refused with the fixed note under the row that was pressed, where the eye already is, and the same words go to the app's live region, because a status that mounts already holding its text is not reliably read out. Each example line is its own block: its leading spaces, then its code in a span of its own that wraps inside itself with a 2ch hanging indent, so at text size 1.5 on a phone a wrapped tail sits right of its line's code and never reads as a dedent. The spaces and the code share one row that never breaks, because when the spaces were loose text the browser could break straight after them and leave a row that looked blank with the code on the next; the spaces stay real text, so copied code and a screen reader's character reading keep the indent. A wrap falls between a call and what it is given: a <wbr> after each opening bracket outside a string gives the browser that break, so print("low") wraps as print( and "low") instead of splitting the string, and a piece is only broken elsewhere when it is too wide for its row on its own. A comment's # and the word after it share a span that never wraps inside, so print(eggs[0])  # 3 moves # 3 to the next row rather than leaving a # at the end of one; the rest of a comment wraps like any text, since a whole comment such as # 0, 1, 2 can be wider than an indented row. A <wbr> and a span add no character, so copied code is unchanged. After a buy, focus moves to the row's Owned, since the Buy that had it is gone. Opened from a report's concept link, focus lands on that tier's card heading, which the browser scrolls into view; otherwise on The Repo's heading. The screen focuses its own target when its part finishes loading, and marks the tier heading data-focus-first so the app's own focus on a screen change picks the same place when the part was already loaded. This file and its words load as their own part, only when The Repo opens. A perk the bank covers plays the coin tick once as it is bought, the same sound as spending in the shop. Version 1.6 (stage 5, Task 7): tier 7 (Deeper) is the seventh card. Its example is three short ones, each under a comment naming its idea, split by blank lines, which the line-by-line layout already keeps at a line's height, so the card needs no new markup and still never scrolls sideways at 360 pixels and text size 1.5. A floor 3 report's concept link opens The Repo on it. Version 1.7 (stage 5, Task 11): the refusal note under a perk is no longer a live region of its own, since Buy already reads it out through the app's live region; a screen reader now hears each refusal once. Version 1.8 (stage 6, Task 11): a Buy the bank can't cover looks off (aria-disabled, dashed and soft) and says Needs 36 more beside the price, which also describes it; a press still says why, as before. With a run on the go and nothing proved, the empty note says Finish this run, and the concepts you prove show up here., since the player may be in their first day. Version 1.9 (stage 6, Task 11 fix round 1): opened mid-run from a report, a card whose tier this run has proved, which the save gains only when the run ends, says You proved this on this run. It joins your cards when the run ends. in place of how to prove it, so it agrees with the report's Concepts proved line; it keeps the dashed outline, since the card is not in the save yet, and the words carry the difference.
 */
import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useGame } from '../app/GameProvider.tsx'
import { useSound } from '../app/SoundProvider.tsx'
import { PERKS, PERKS_AFTER_RUN_NOTE, PERK_SHORT_NOTE } from '../content/perkWords.ts'
import { REFERENCE_CARDS, TIERS, TIER_PROVER } from '../content/reference.ts'
import type { Tier } from '../content/reference.ts'
import { PERK_IDS } from '../core/perks.ts'
import type { PerkId } from '../core/perks.ts'
import { tiersProvedThisRun } from '../game/flow.ts'
import { Button } from '../ui/Button.tsx'
import { announce } from '../ui/LiveRegion.tsx'
import { StickyNote } from '../ui/StickyNote.tsx'
import { REPO_BACK } from './repo/RepoFrame.tsx'
import './repo/repo.css'

/** The fixed empty state from the spec, shown until a tier is proved. */
export const REPO_EMPTY_NOTE = 'Nothing proved yet. Start your first day, and the concepts you prove will show up here.'

/** The empty state while a run is on the go, which may be the first day itself; concepts are proved when a run ends. */
export const REPO_EMPTY_MID_RUN = 'Finish this run, and the concepts you prove show up here.'

/** A card's line, in place of how to prove it, when the run in hand has proved its tier and the save gains it only when the run ends. */
export const REPO_THIS_RUN_LINE = 'You proved this on this run. It joins your cards when the run ends.'

// Renders one perk's row: its name and words, then its price and Buy, or Owned once bought, with the refusal note under it after a short press; buy() reads that note out, so the note itself is no second live region. A Buy the bank can't cover looks off and says how much more it needs, and a press still says why.
function PerkRow({ id, owned, locked, short, refused, onBuy, ownedRef }: {
  id: PerkId
  owned: boolean
  locked: boolean
  short: number
  refused: boolean
  onBuy: () => void
  ownedRef: (el: HTMLElement | null) => void
}) {
  const perk = PERKS[id]
  const ids = useId()
  return (
    <li className="repo-perk" data-owned={owned}>
      <div className="repo-perk-words">
        <h3 id={`${ids}-name`}>{perk.name}</h3>
        <p>{perk.text}</p>
      </div>
      <div className="repo-perk-buy">
        {owned ? (
          <p ref={ownedRef} className="repo-owned" tabIndex={-1}>
            Owned
          </p>
        ) : (
          <>
            <p id={`${ids}-price`} className="repo-price">
              {perk.price} Bug Bounty
            </p>
            {short > 0 && !locked && (
              <p id={`${ids}-short`} className="repo-short">
                Needs {short} more
              </p>
            )}
            <Button
              variant="plain"
              disabled={locked}
              aria-disabled={(short > 0 && !locked) || undefined}
              aria-describedby={short > 0 && !locked ? `${ids}-price ${ids}-short` : `${ids}-price`}
              onClick={onBuy}
            >
              Buy{' '}
              <span className="visually-hidden">{perk.name}</span>
            </Button>
          </>
        )}
      </div>
      {refused && (
        <div className="repo-perk-note">
          <StickyNote tone="warn" live={false}>
            {PERK_SHORT_NOTE}
          </StickyNote>
        </div>
      )}
    </li>
  )
}

// Splits a line of example code after each opening bracket that starts a call's arguments, outside any string or comment, with a <wbr> so a wrap can fall between a call and what it is given, and keeps a comment's # with the word after it in a span of its own.
function withBreaks(code: string): ReactNode[] {
  const parts: ReactNode[] = []
  let quote: string | null = null
  let from = 0
  for (let i = 0; i < code.length; i++) {
    const ch = code[i]
    if (quote !== null) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '#') {
      const start = /^#\s*\S*/.exec(code.slice(i))![0]
      parts.push(code.slice(from, i), <span key={i} className="ref-comment">{start}</span>)
      from = i + start.length
      break
    } else if (ch === '(' && code[i + 1] !== ')') {
      parts.push(code.slice(from, i + 1), <wbr key={i} />)
      from = i + 1
    }
  }
  if (from < code.length) parts.push(code.slice(from))
  return parts
}

// Renders one reference card: proved, with its concepts and example, or a dashed outline that says it joins the cards when the run ends (proved on this run) or names the bug that proves it.
function ReferenceCard({ tier, proved, thisRun, first, headingRef }: { tier: Tier; proved: boolean; thisRun: boolean; first: boolean; headingRef: (el: HTMLHeadingElement | null) => void }) {
  const card = REFERENCE_CARDS[tier]
  return (
    <li className="ref-card" data-proved={proved} id={`reference-tier-${tier}`}>
      <p className="kicker">Tier {tier}</p>
      <h3 ref={headingRef} tabIndex={-1} data-focus-first={first || undefined}>
        {card.name}
      </h3>
      {proved ? (
        <>
          <p>{card.concepts}</p>
          <pre className="ref-example">
            <code>
              {card.example.split('\n').map((line, i) => {
                const indent = /^ */.exec(line)![0].length
                return (
                  <span key={i} className="ref-line" style={{ '--indent': `${indent}ch` } as CSSProperties}>
                    {line.slice(0, indent)}
                    <span className="ref-code">{withBreaks(line.slice(indent))}</span>
                  </span>
                )
              })}
            </code>
          </pre>
        </>
      ) : thisRun ? (
        <p className="ref-prove">{REPO_THIS_RUN_LINE}</p>
      ) : (
        <p className="ref-prove">Prove this by beating {TIER_PROVER[tier]}.</p>
      )}
    </li>
  )
}

// Renders The Repo.
export default function RepoScreen() {
  const { state, dispatch, runSaved } = useGame()
  const sound = useSound()
  const save = state.save
  const from = state.repo?.from ?? 'title'
  const openAt = state.repo?.tier ?? null
  const [tried, setTried] = useState<PerkId | null>(null)
  const [bought, setBought] = useState<PerkId | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const tierHeadings = useRef(new Map<number, HTMLHeadingElement>())
  const ownedLabels = useRef(new Map<PerkId, HTMLElement>())
  const proved = new Set(save.provedTiers)
  const thisRun = new Set(tiersProvedThisRun(state))
  const provedCount = TIERS.filter((tier) => proved.has(tier)).length
  const refusedShort = state.notes.includes('notEnoughBounty')

  useEffect(() => {
    const target = openAt === null ? heading.current : tierHeadings.current.get(openAt)
    target?.focus()
  }, [openAt])

  useEffect(() => {
    if (bought !== null) ownedLabels.current.get(bought)?.focus()
  }, [bought])

  // Asks to buy a perk, and says what happened: the refusal note when the bank is short, the purchase when it covers it.
  function buy(id: PerkId) {
    setTried(id)
    dispatch({ type: 'buyPerk', perk: id })
    if (save.bankedBounty < PERKS[id].price) return announce(PERK_SHORT_NOTE)
    setBought(id)
    sound('spend')
    announce(`Bought ${PERKS[id].name}. ${save.bankedBounty - PERKS[id].price} Bug Bounty left in the bank.`)
  }

  return (
    <div className="between repo">
      <header className="between-header">
        <h1 id="screen-heading" ref={heading} tabIndex={-1}>
          The Repo
        </h1>
        <p className="lede">The office between runs. Perks bought here start with every run, and every concept you prove gets a card here.</p>
        <p className="between-numbers">Bug Bounty banked: {save.bankedBounty}</p>
      </header>

      <section className="between-section" aria-labelledby="repo-perks">
        <h2 id="repo-perks">Perks</h2>
        {runSaved && <StickyNote tone="info">{PERKS_AFTER_RUN_NOTE}</StickyNote>}
        <ul className="repo-shelf" aria-labelledby="repo-perks">
          {PERK_IDS.map((id) => (
            <PerkRow
              key={id}
              id={id}
              owned={save.perks.includes(id)}
              locked={runSaved}
              short={Math.max(0, PERKS[id].price - save.bankedBounty)}
              refused={refusedShort && tried === id}
              onBuy={() => buy(id)}
              ownedRef={(el) => {
                if (el === null) ownedLabels.current.delete(id)
                else ownedLabels.current.set(id, el)
              }}
            />
          ))}
        </ul>
      </section>

      <section className="between-section" aria-labelledby="repo-reference">
        <h2 id="repo-reference">Reference cards</h2>
        <p className="meta">{provedCount} of {TIERS.length} concepts proved</p>
        {provedCount === 0 && <StickyNote tone="info">{runSaved ? REPO_EMPTY_MID_RUN : REPO_EMPTY_NOTE}</StickyNote>}
        <ul className="ref-cards" aria-label="Reference cards">
          {TIERS.map((tier) => (
            <ReferenceCard
              key={tier}
              tier={tier}
              proved={proved.has(tier)}
              thisRun={thisRun.has(tier)}
              first={openAt === tier}
              headingRef={(el) => {
                if (el === null) tierHeadings.current.delete(tier)
                else tierHeadings.current.set(tier, el)
              }}
            />
          ))}
        </ul>
      </section>

      <div className="actions">
        <Button variant="accent" onClick={() => dispatch({ type: 'closeRepo' })}>
          {REPO_BACK[from]}
        </Button>
      </div>
    </div>
  )
}
