/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: The words on a card: its line of Python, one short line on what it does, and the full label a screen reader reads, including the three floor 2 cards.
 * Decision: Built from the card's own values, so an upgrade or a different if condition changes the text with no second table to keep in step. The code line is what the card writes when played on its own; print shows print("hit") even though after x = 5 it becomes print(x), and its effect line says so. The spoken part (upgrade and cost) is kept apart so a hand card can read it out between its code and effect, making the card's name the same as its label. for h in hits prints how many items hits has right now when the fight gives the count, and how many it starts with anywhere else, so the face always shows a current value. An upgrade that only lowers the cost says the new cost first, so "After upgrade" never repeats the same words.
 */
import { DEFAULT_CONDITION, upgradedCopy } from './cards.ts'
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

/** What a card face may need from the fight it is in: how many items hits has this turn. */
export interface FaceContext {
  hits?: number
}

// Writes a count of items with the right word for one or many.
function items(n: number): string {
  return `${n} ${n === 1 ? 'item' : 'items'}`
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
