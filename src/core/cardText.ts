/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.5
 * Intent: The words on a card: its line of Python, one short line on what it does, and the full label a screen reader reads, including the three floor 2 cards and the three floor 3 cards.
 * Decision: Built from the card's own values, so an upgrade or a different if condition changes the text with no second table to keep in step. The code line is what the card writes when played on its own; print shows print("hit") even though after x = 5 it becomes print(x), and its effect line says so. The spoken part (upgrade and cost) is kept apart so a hand card can read it out between its code and effect, making the card's name the same as its label. for h in hits prints how many items hits has right now when the fight gives the count, and how many it starts with anywhere else, so the face always shows a current value. An upgrade that only lowers the cost says the new cost first, so "After upgrade" never repeats the same words. Version 1.4 (stage 5): the with card says it clears plates even when the card inside fails, since that is the lesson. fall's card shows the recursive function it calls and adds up its calls, worked out by fallDamage so the sum on the card is the damage the fight deals. The hand comprehension says how many cards would stay in hand if it were played now and what that deals, when the fight gives the count. Version 1.5 (stage 5, Task 7): fall's effect line says what fall(n) returns in words around whole Python expressions (fall(n), n == 0, n + fall(n - 1)), so no prose sits inside a piece of code; its sum still comes from fallDamage.
 */
import { DEFAULT_CONDITION, fallDamage, upgradedCopy } from './cards.ts'
import type { Card, Condition } from './cards.ts'

/** What a card face shows and what assistive tech reads for it. */
export interface CardFace {
  /** The card's Python, as the program panel would show it. */
  code: string
  /** One short sentence on what the card does. */
  effect: string
  /** What only a screen reader hears between code and effect: the upgrade and the cost. */
  spoken: string
  /** The whole card in words: code, upgrade, cost and effect. */
  label: string
}

// Renders an if condition the way the program panel does.
function conditionText(c: Condition): string {
  return c.op === 'is not None' ? `${c.subject} is not None` : `${c.subject} ${c.op} ${c.value ?? 0}`
}

// Says in words what an if card checks.
function conditionEffect(c: Condition): string {
  if (c.op === 'is not None') return 'Runs the next card only if x exists. Safe first card against a null pointer.'
  const subject = c.subject === 'bug.hp' ? "the bug's HP" : c.subject === 'moth.laps' ? "the moth's laps" : 'x'
  const op = c.op === '<' ? 'is under' : 'is over'
  return `Runs the next card only if ${subject} ${op} ${c.value ?? 0}.`
}

/** What a card face may need from the fight it is in: how many items hits has this turn, and how many other cards are in the hand with it. */
export interface FaceContext {
  hits?: number
  handLeft?: number
}

// Writes a count of items with the right word for one or many.
function items(n: number): string {
  return `${n} ${n === 1 ? 'item' : 'items'}`
}

// Writes a count of cards with the right word for one or many.
function cardCount(n: number): string {
  return `${n} ${n === 1 ? 'card' : 'cards'}`
}

// Writes fall(n) as the sum its calls add up to, such as 3 + 2 + 1 = 6.
function fallSum(n: number): string {
  const terms = Array.from({ length: Math.max(n, 0) }, (_, k) => String(n - k))
  return `${terms.length > 0 ? terms.join(' + ') : '0'} = ${fallDamage(n)}`
}

// Returns the code line and the effect line for a card.
function codeAndEffect(card: Card, ctx: FaceContext = {}): { code: string; effect: string } {
  switch (card.id) {
    case 'print':
      return { code: 'print("hit")', effect: `Deals ${card.damage ?? 0} damage.` }
    case 'assign':
      return { code: `x = ${card.value ?? 0}`, effect: `Stores ${card.value ?? 0} in x, so a later print deals x.` }
    case 'if': {
      const condition = card.condition ?? DEFAULT_CONDITION
      return { code: `if ${conditionText(condition)}:`, effect: conditionEffect(condition) }
    }
    case 'for':
      return { code: `for i in range(${card.repeat ?? 0}):`, effect: `Runs the next card ${card.repeat ?? 0} times.` }
    case 'tryExcept': {
      const blocks = card.blocks ?? 0
      return { code: 'try:', effect: `Blocks ${blocks} ${blocks === 1 ? 'hit' : 'hits'}, then runs the next card.` }
    }
    case 'break':
      return { code: 'break', effect: 'Stops a looping bug from healing.' }
    case 'squash':
      return { code: 'squash()', effect: 'Finishes a bug under 10 HP. Otherwise deals 1 damage.' }
    case 'forHits': {
      const start = card.items ?? 1
      const count =
        ctx.hits === undefined ? `hits starts with ${items(start)} and gains one each turn.` : `hits has ${items(ctx.hits + start - 1)}, one more each turn.`
      return { code: 'for h in hits:', effect: `Runs the next card once per item in hits. ${count}` }
    }
    case 'defStrike':
      return { code: 'def strike():', effect: 'Saves the next card as strike(). Every program after this turn calls strike() first.' }
    case 'raiseInterrupt':
      return { code: 'raise KeyboardInterrupt', effect: 'Stops your program here. The bug skips its next move, but never two in a row.' }
    case 'withOpen': {
      const blocks = card.blocks ?? 0
      const shield = blocks > 0 ? ` and blocks ${blocks} ${blocks === 1 ? 'hit' : 'hits'}` : ''
      return { code: 'with open("plates") as f:', effect: `Runs the next card, then clears every plate on you${shield} when the block ends, even if that card failed.` }
    }
    case 'fall': {
      const n = card.value ?? 0
      return {
        code: `bug.hp -= fall(${n})`,
        effect: `fall(n) returns 0 when n == 0, otherwise n + fall(n - 1). Each call waits on a smaller one: ${fallSum(n)} damage.`,
      }
    }
    case 'sumHand': {
      const per = card.damage ?? 0
      const now = ctx.handLeft === undefined ? '' : ` Played now, hand has ${cardCount(ctx.handLeft)}: ${per * ctx.handLeft} damage.`
      return { code: `bug.hp -= sum([${per} for c in hand])`, effect: `Deals ${per} damage for each card left in your hand when it runs.${now}` }
    }
  }
}

/** What a card will do once it is upgraded, worded from the upgraded card itself so it always matches what the player gets. */
export function upgradedEffect(card: Card): string {
  const upgraded = upgradedCopy(card)
  const effect = codeAndEffect(upgraded).effect
  return upgraded.cost === card.cost ? effect : `Costs ${upgraded.cost} Compute. ${effect}`
}

/** The words for a card face and its screen reader label, with current values from the fight when it gives them. */
export function cardFace(card: Card, ctx: FaceContext = {}): CardFace {
  const { code, effect } = codeAndEffect(card, ctx)
  const spoken = `${card.upgraded ? ', upgraded' : ''}, costs ${card.cost} Compute.`
  return { code, effect, spoken, label: `${code}${spoken} ${effect}` }
}
