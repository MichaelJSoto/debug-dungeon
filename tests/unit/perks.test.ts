/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.1
 * Intent: Checks the perk rules: the four perks' names, words and prices (prices in core, words in The Repo's own content so the first screen never loads them), what each does to a new run, buying one with banked Bug Bounty and every refusal, and the Linter's look ahead at a bug's next two moves.
 * Decision: Perks are pure data and pure functions, so these tests build runs, saves and fights directly and compare exact numbers from the plan; the Linter's look ahead is checked against the moves the fight engine really makes, including a turn a raise skips.
 */
import { expect, test } from 'vitest'
import * as corePerks from '../../src/core/perks.ts'
import { PERK_IDS, PERK_PRICES, buyPerk } from '../../src/core/perks.ts'
import { PERKS, PERKS_AFTER_RUN_NOTE, PERK_SHORT_NOTE, PERK_WORDS } from '../../src/content/perkWords.ts'
import type { PerkId } from '../../src/core/perks.ts'
import { newRun } from '../../src/core/run.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'
import { BUGS, toughen, upcomingIntents } from '../../src/core/bugs.ts'
import type { BugDef } from '../../src/core/bugs.ts'
import { makeCard } from '../../src/core/cards.ts'
import type { Card, CardId } from '../../src/core/cards.ts'
import { endTurn, playCard, startFight } from '../../src/core/fight.ts'
import type { FightState } from '../../src/core/fight.ts'
import { createRng } from '../../src/core/rng.ts'

// Makes a save with this bank and these perks, sharing nothing with the frozen default.
function saveWith(bankedBounty: number, perks: PerkId[] = []): SaveData {
  return { ...structuredClone({ ...DEFAULT_SAVE, provedTiers: [], perks: [], settings: { ...DEFAULT_SAVE.settings } }), bankedBounty, perks }
}

// Starts a fight against a bug with exactly these cards (uids c0, c1, ...), so the whole deck is the hand.
function fightAgainst(bug: BugDef, ids: CardId[] = ['print', 'print', 'print', 'print', 'print']): FightState {
  const deck: Card[] = ids.map((id, i) => makeCard(id, `c${i}`))
  return startFight(bug, deck, { hp: 40, maxHp: 40 }, createRng('perks'))
}

// Checks the four perks carry the spec's names, words and prices, in The Repo's order.
test('the four perks have their names, words and prices', () => {
  expect(PERK_IDS).toEqual(['extraRam', 'warmCache', 'cleanBuild', 'linter'])
  expect(PERKS).toEqual({
    extraRam: { name: 'Extra RAM', text: 'Start every run with 5 more max HP.', price: 60 },
    warmCache: { name: 'Warm cache', text: 'Start every run with 15 Bug Bounty.', price: 50 },
    cleanBuild: { name: 'Clean build', text: 'One starter print card starts upgraded.', price: 70 },
    linter: { name: 'Linter', text: "See each bug's next two moves, not just the next one.", price: 80 },
  })
  expect(PERK_SHORT_NOTE).toBe('Not enough banked Bug Bounty yet. Every run banks some, win or lose.')
  expect(PERKS_AFTER_RUN_NOTE).toBe('Finish this run first. Perks start with your next run.')
  for (const words of [...Object.values(PERKS).flatMap((p) => [p.name, p.text]), PERK_SHORT_NOTE, PERKS_AFTER_RUN_NOTE]) {
    expect(words).not.toMatch(/\u2014/)
  }
})

// Checks the rules in core carry only the prices, so the first screen never downloads a perk's name or words.
test('core keeps the prices and the words live with The Repo', () => {
  expect(PERK_PRICES).toEqual({ extraRam: 60, warmCache: 50, cleanBuild: 70, linter: 80 })
  expect('PERKS' in corePerks).toBe(false)
  expect('PERK_SHORT_NOTE' in corePerks).toBe(false)
  expect(Object.keys(PERK_WORDS)).toEqual([...PERK_IDS])
  for (const id of PERK_IDS) expect(PERKS[id]).toEqual({ ...PERK_WORDS[id], price: PERK_PRICES[id] })
})

// Checks a run with no perks is the plain starter run, and the default is no perks.
test('a run with no perks starts plain', () => {
  const run = newRun('perk-seed', 'student')
  expect(run.perks).toEqual([])
  expect(run.startBounty).toBe(0)
  expect(newRun('perk-seed', 'student', [])).toEqual(run)
})

// Checks Extra RAM starts the run with 5 more max HP, at full HP.
test('Extra RAM starts the run at 45 of 45 HP', () => {
  const run = newRun('perk-seed', 'student', ['extraRam'])
  expect(run.maxHp).toBe(45)
  expect(run.hp).toBe(45)
  expect(run.bounty).toBe(0)
  expect(run.perks).toEqual(['extraRam'])
})

// Checks Warm cache starts the run with 15 Bug Bounty and remembers that as the starting amount.
test('Warm cache starts the run with 15 Bug Bounty', () => {
  const run = newRun('perk-seed', 'student', ['warmCache'])
  expect(run.bounty).toBe(15)
  expect(run.startBounty).toBe(15)
  expect(run.maxHp).toBe(40)
})

// Checks Clean build upgrades exactly one starter print, the first, and nothing else in the deck.
test('Clean build upgrades exactly one starter print', () => {
  const plain = newRun('perk-seed', 'student')
  const run = newRun('perk-seed', 'student', ['cleanBuild'])
  const upgraded = run.deck.filter((c) => c.upgraded)
  expect(upgraded).toHaveLength(1)
  expect(upgraded[0]).toMatchObject({ id: 'print', uid: 'starter-0', upgraded: true })
  expect(upgraded[0]).toEqual(makeCard('print', 'starter-0', { upgraded: true }))
  expect(run.deck.filter((c) => c.id === 'print' && !c.upgraded)).toHaveLength(2)
  expect(run.deck.slice(1)).toEqual(plain.deck.slice(1))
})

// Checks Linter is recorded on the run and changes nothing else about how it starts.
test('Linter is recorded and changes nothing else', () => {
  const plain = newRun('perk-seed', 'student')
  const run = newRun('perk-seed', 'student', ['linter'])
  expect(run.perks).toEqual(['linter'])
  expect({ ...run, perks: [] }).toEqual(plain)
})

// Checks a run's perks are kept in The Repo's order, with repeats and unknown ids dropped, so the same perks always start the same run.
test('perks are kept in order with no repeats or unknown ids', () => {
  const run = newRun('perk-seed', 'beginner', ['linter', 'extraRam', 'linter', 'bogus' as PerkId])
  expect(run.perks).toEqual(['extraRam', 'linter'])
  const all = newRun('perk-seed', 'beginner', ['cleanBuild', 'warmCache', 'linter', 'extraRam'])
  expect(all).toEqual(newRun('perk-seed', 'beginner', [...PERK_IDS]))
  expect(all).toMatchObject({ maxHp: 45, hp: 45, bounty: 15, startBounty: 15 })
})

// Checks buying a perk takes its price from the bank and adds it to the save, without touching the save passed in.
test('buyPerkSpendsAndRecords', () => {
  const save = saveWith(100, ['linter'])
  const result = buyPerk(save, 'extraRam', false)
  expect(result.ok).toBe(true)
  if (!result.ok) return
  expect(result.save.bankedBounty).toBe(40)
  expect(result.save.perks).toEqual(['extraRam', 'linter'])
  expect(result.save.provedTiers).toEqual(save.provedTiers)
  expect(result.save.settings).toEqual(save.settings)
  expect(result.save.v1BankSeen).toBe(save.v1BankSeen)
  expect(save.bankedBounty).toBe(100)
  expect(save.perks).toEqual(['linter'])
  const exact = buyPerk(saveWith(80), 'linter', false)
  expect(exact.ok && exact.save.bankedBounty).toBe(0)
})

// Checks a perk that costs more than the bank is refused and nothing is spent.
test('buyPerkRefusesWithoutBounty', () => {
  const save = saveWith(49)
  expect(buyPerk(save, 'warmCache', false)).toEqual({ ok: false, reason: 'not_enough_bounty' })
  expect(save.bankedBounty).toBe(49)
})

// Checks a perk already owned is refused and nothing is spent.
test('refusesOwned', () => {
  expect(buyPerk(saveWith(500, ['cleanBuild']), 'cleanBuild', false)).toEqual({ ok: false, reason: 'owned' })
})

// Checks nothing can be bought while a run is saved for Continue, even with plenty banked.
test('refusesWhileARunIsSaved', () => {
  expect(buyPerk(saveWith(500), 'extraRam', true)).toEqual({ ok: false, reason: 'run_in_progress' })
})

// Checks the look ahead lists the bug's next moves in order from where it is, wrapping round its list.
test('upcomingIntents lists the next moves in order and wraps', () => {
  const imp = fightAgainst(BUGS.indentationImp)
  expect(upcomingIntents(imp, 2)).toEqual([{ kind: 'shove' }, { kind: 'attack', amount: 5 }])
  const after = endTurn(imp, createRng('turn'))
  expect(upcomingIntents(after, 2)).toEqual([{ kind: 'attack', amount: 5 }, { kind: 'shove' }])
  expect(upcomingIntents(after, 3)).toEqual([{ kind: 'attack', amount: 5 }, { kind: 'shove' }, { kind: 'attack', amount: 5 }])
  expect(upcomingIntents(after, 0)).toEqual([])
})

// Checks a one-move bug like the rats shows its race both times, and a tough copy shows its tougher numbers.
test('upcomingIntents repeats a one-move bug and keeps tough numbers', () => {
  expect(upcomingIntents(fightAgainst(BUGS.raceConditionRats), 2)).toEqual([
    { kind: 'race', amount: 4 },
    { kind: 'race', amount: 4 },
  ])
  expect(upcomingIntents(fightAgainst(toughen(BUGS.typoTermite)), 2)).toEqual([{ kind: 'rename' }, { kind: 'attack', amount: 7 }])
})

// Checks a turn skipped by a raise is not a move: the bug makes the same next move one turn later, so the look ahead before and after the skip is the same.
test('upcomingIntents after an interrupted turn still starts at the skipped move', () => {
  const imp = fightAgainst(BUGS.indentationImp, ['raiseInterrupt', 'print', 'print', 'print', 'print'])
  const before = upcomingIntents(imp, 2)
  const played = playCard(imp, 'c0')
  if (!played.ok) throw new Error('raise was refused')
  const skipped = endTurn(played.state, createRng('turn'))
  expect(skipped.log.some((e) => e.kind === 'interrupted')).toBe(true)
  expect(skipped.bug.intentIndex).toBe(imp.bug.intentIndex)
  expect(upcomingIntents(skipped, 2)).toEqual(before)
  expect(upcomingIntents(skipped, 2)[0]).toEqual({ kind: 'shove' })
})
