/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.5
 * Intent: Card data for the fight deck: the seven base cards, the three floor 2 cards (for h in hits, def strike, raise KeyboardInterrupt) and the three floor 3 cards (with open, fall and the hand comprehension), their Compute costs and values, and how a card instance is built.
 * Decision: Costs and values live in one CARD_DEFS table so balance changes are data edits, and makeCard copies them so no card ever shares an object with the table. The floor 2 cards teach the concept tiers 4 (lists), 5 (functions) and 6 (errors), one each. for h in hits keeps how many items hits starts with on the card (items), because its upgrade changes that start and nothing else. The strike() line a def adds belongs to no card, so it gets its own fixed uid that no card can have. A print saved by def strike() keeps whether its program wrote it as print(x) (readsX), because the saved copy no longer has the assign that came before it. Version 1.5 (stage 5): floor 3 adds three tier 7 cards. with open is a header whose upgrade gives shield when its block ends, kept in blocks like try's, so the shield number lives in one field. fall keeps the n it is called with in value and its damage comes from fallDamage, the same sum the recursive function on the card works out. The hand comprehension keeps its damage per card in damage, like print.
 */

/** Every card the deck can hold. */
export type CardId =
  | 'print'
  | 'assign'
  | 'if'
  | 'for'
  | 'tryExcept'
  | 'break'
  | 'squash'
  | 'forHits'
  | 'defStrike'
  | 'raiseInterrupt'
  | 'withOpen'
  | 'fall'
  | 'sumHand'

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
  /** For h in hits: how many items hits has on the first turn; it gains one each turn after. */
  items?: number
  condition?: Condition
  /** Only on a print that def strike() saved: true when an x = assign came before it in its program, so the panel wrote it as print(x) and strike() reads x when it runs. */
  readsX?: boolean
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
  forHits: { id: 'forHits', cost: 2, items: 1 },
  defStrike: { id: 'defStrike', cost: 2 },
  raiseInterrupt: { id: 'raiseInterrupt', cost: 1 },
  withOpen: { id: 'withOpen', cost: 1 },
  fall: { id: 'fall', cost: 2, value: 3 },
  sumHand: { id: 'sumHand', cost: 1, damage: 2 },
}

/** The uid the strike() line at the top of a program and its run go by; no card has it. */
export const STRIKE_UID = 'strike()'

/** Values an upgraded card uses in place of its base values; cards not listed do not change. */
const UPGRADES: Partial<Record<CardId, Partial<Card>>> = {
  print: { damage: 4 },
  for: { repeat: 4 },
  tryExcept: { blocks: 2 },
  forHits: { items: 2 },
  defStrike: { cost: 1 },
  withOpen: { blocks: 2 },
  fall: { value: 4 },
  sumHand: { damage: 3 },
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

/** The cards that open a block. */
const HEADERS: ReadonlySet<CardId> = new Set<CardId>(['if', 'for', 'tryExcept', 'forHits', 'defStrike', 'withOpen'])

// Says whether a card opens a block (if, for, try, for h in hits, def, with) whose body is the next card.
export function isHeader(card: Card): boolean {
  return HEADERS.has(card.id)
}

// Works out fall(n) the way the recursive function on the card does: n + fall(n - 1), down to fall(0) = 0.
export function fallDamage(n: number): number {
  return n <= 0 ? 0 : n + fallDamage(n - 1)
}
