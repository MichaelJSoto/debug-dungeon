/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: Card data for the fight deck: the seven base cards, their Compute costs and values, and how a card instance is built.
 * Decision: Costs and values live in one CARD_DEFS table so balance changes are data edits, and makeCard copies them so no card ever shares an object with the table.
 */

/** Every card the deck can hold. */
export type CardId = 'print' | 'assign' | 'if' | 'for' | 'tryExcept' | 'break' | 'squash'

/** The test an if card makes; "is not None" takes no value. */
export type Condition = {
  subject: 'bug.hp' | 'moth.laps' | 'x'
  op: '<' | '>' | 'is not None'
  value?: number
}

/** One card instance in a deck, hand or program. */
export interface Card {
  uid: string
  id: CardId
  cost: number
  upgraded: boolean
  damage?: number
  value?: number
  repeat?: number
  blocks?: number
  condition?: Condition
}

/** Base Compute cost and values of each card before any upgrade. */
export const CARD_DEFS: Record<CardId, Omit<Card, 'uid' | 'upgraded'>> = {
  print: { id: 'print', cost: 1, damage: 3 },
  assign: { id: 'assign', cost: 0, value: 5 },
  if: { id: 'if', cost: 1 },
  for: { id: 'for', cost: 2, repeat: 3 },
  tryExcept: { id: 'tryExcept', cost: 1, blocks: 1 },
  break: { id: 'break', cost: 1 },
  squash: { id: 'squash', cost: 2 },
}

/** Values an upgraded card uses in place of its base values; cards not listed do not change. */
const UPGRADES: Partial<Record<CardId, Partial<Card>>> = {
  print: { damage: 4 },
  for: { repeat: 4 },
  tryExcept: { blocks: 2 },
}

/** The condition an if card gets when none is given. */
export const DEFAULT_CONDITION: Condition = { subject: 'bug.hp', op: '<', value: 10 }

// Builds a card instance from CARD_DEFS, applying the upgrade and, for if cards, the given or default condition.
export function makeCard(id: CardId, uid: string, opts: { upgraded?: boolean; condition?: Condition } = {}): Card {
  const upgraded = opts.upgraded ?? false
  const card: Card = { ...CARD_DEFS[id], uid, upgraded }
  if (upgraded) Object.assign(card, UPGRADES[id])
  if (id === 'if') card.condition = { ...(opts.condition ?? DEFAULT_CONDITION) }
  return card
}

// Builds the upgraded copy of a card, keeping its uid and any if condition.
export function upgradedCopy(card: Card): Card {
  return makeCard(card.id, card.uid, { upgraded: true, condition: card.condition })
}

// Says whether a card opens a block (if, for, try) whose body is the next card.
export function isHeader(card: Card): boolean {
  return card.id === 'if' || card.id === 'for' || card.id === 'tryExcept'
}
