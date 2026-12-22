/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.14
 * Intent: Checks the card fight screen: what it shows, playing and taking back cards, Compute, the End turn playback, input during playback, focus and the accent rule, how a raise and for h in hits show, a tougher floor 2 bug's own numbers and words, the Linter perk's next two moves, and floor 3's live Topple words and Vanish warning.
 * Decision: The real game flow runs under a fake arena, and each test starts from a fight with a hand chosen for it, so every number on screen can be predicted from the card and bug rules. Version 1.8 (stage 5): the Ogre's Topple words are checked with the live plate count, and an armed Vanish is warned about in the program panel and read out on the turn it hits, like the null pointer. Version 1.9 (stage 5, Task 6): the hand comprehension in the hand prints how many cards would stay in hand if it were played now, and the number drops as other cards are played. Version 1.10 (stage 5, Task 7): the Ogre's plates show on the player's side as a pile that says its count in words, with the drawn stack hidden from screen readers, and the count steps with the playback, up on a Stack and gone on a Topple. Version 1.11 (stage 6, Task 11): the screen audit's fight fixes: program lines keep their leading spaces, a folded program keeps the newest card's line with the headers that hold it and its real line numbers, the toggle counts the lines, and a hand card's code is drawn in pieces that keep each comparison whole and wrap only between pieces. Style rules are read from the style sheet, since jsdom lays nothing out. Version 1.12 (stage 6, Task 11 fix round 1): the arena's caps grow with the text size once, never multiplied by it again, and a laptop keeps the caps it had before the audit. Version 1.13 (stage 6, Task 11): a hand card's key hint reads Key 1 to Key 5, and the Linter's intent lines are compared with the code marks taken out, as they are drawn. Version 1.14 (stage 7): Take back names the line on screen, print(x) after x = 5, and a break inside a def keeps its own name.
 */
import { readFileSync } from 'node:fs'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import { plainWords } from '../../src/ui/CodeText.tsx'
import type { ArenaCommand, ArenaHandle } from '../../src/arena/types.ts'
import { BUGS, INTERRUPTED_TEXT, toppleText, toughen } from '../../src/core/bugs.ts'
import type { BugDef, BugId } from '../../src/core/bugs.ts'
import type { PerkId } from '../../src/core/perks.ts'
import { makeCard } from '../../src/core/cards.ts'
import type { CardId } from '../../src/core/cards.ts'
import { cardFace } from '../../src/core/cardText.ts'
import { startFight } from '../../src/core/fight.ts'
import { createRng } from '../../src/core/rng.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import { SHOVE_WARNING } from '../../src/screens/FightScreen.tsx'
import { NULL_POINT_WARNING, ProgramPanel, VANISH_WARNING, foldKeeps } from '../../src/screens/fight/ProgramPanel.tsx'
import { programLines } from '../../src/core/program.ts'
import { codeChunks } from '../../src/ui/CardFace.tsx'
import type { GameState } from '../../src/game/flow.ts'
import { memoryStorage } from './support/memoryStorage.ts'

/** How long a whole turn's playback may take in these tests. */
const PLAYBACK_WAIT = { timeout: 4000 }

// Builds a game on the tutorial's moth room, with a fight whose deck is exactly these cards (uids c0, c1, ...).
function fightWith(ids: CardId[], opts: { bug?: BugId; bugHp?: number } = {}): GameState {
  let state = initialGame(structuredClone(DEFAULT_SAVE), false)
  state = gameReducer(state, { type: 'startTutorial' })
  state = gameReducer(state, { type: 'enterRoom', roomId: 'tut-moth' })
  const deck = ids.map((id, i) => makeCard(id, `c${i}`))
  const fight = startFight(BUGS[opts.bug ?? 'infiniteLoopMoth'], deck, { hp: state.run!.hp, maxHp: state.run!.maxHp }, createRng('ui'))
  if (opts.bugHp !== undefined) fight.bug.hp = opts.bugHp
  return { ...state, fight }
}

// Renders the app on the given fight with a fake arena that records every command.
function renderFight(state: GameState): { sent: ArenaCommand[] } {
  const sent: ArenaCommand[] = []
  // Stands in for the Phaser arena and keeps what the screen sends it.
  const arena = async (): Promise<ArenaHandle> => ({ send: (cmd) => sent.push(cmd), destroy: () => undefined })
  render(<App storage={memoryStorage()} initial={state} arena={arena} />)
  return { sent }
}

// Finds a hand card's button by its card id: its name starts with the card's own label.
function handCard(id: CardId, extra = {}): HTMLElement {
  const label = cardFace(makeCard(id, 'x', extra)).label
  const startsWith = (name: string) => name === label || name.startsWith(`${label} `)
  return within(screen.getByRole('group', { name: 'Your hand' })).getByRole('button', { name: startsWith })
}

// Returns the program panel.
function programPanel(): HTMLElement {
  return screen.getByRole('region', { name: "This turn's program" })
}

// Checks the bug's next move is written out in full beside an icon.
test("the moth's intent text shows in words next to an icon", () => {
  renderFight(fightWith(['print', 'print', 'print', 'print', 'print']))
  expect(screen.getByRole('heading', { level: 1, name: 'Infinite Loop Moth' })).toBeInTheDocument()
  const intent = screen.getByText(BUGS.infiniteLoopMoth.intentText.loopHeal!)
  expect(intent.closest('.intent')!.querySelector('svg[data-icon="loopHeal"]')).not.toBeNull()
  expect(screen.getByText('HP 24 of 24')).toBeInTheDocument()
  expect(screen.getByText('HP 40 of 40')).toBeInTheDocument()
})

// Checks playing print moves it into the program and spends 1 Compute.
test('playing print moves it to the program panel and Compute drops to 2', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['print', 'assign', 'break', 'tryExcept', 'squash']))
  expect(screen.getByText('Compute 3 of 3')).toBeInTheDocument()
  await user.click(handCard('print'))
  expect(within(programPanel()).getByText('print("hit")')).toBeInTheDocument()
  expect(screen.getByText('Compute 2 of 3')).toBeInTheDocument()
  expect(within(screen.getByRole('group', { name: 'Your hand' })).queryByRole('button', { name: cardFace(makeCard('print', 'x')).label })).toBeNull()
})

// Checks a for loop with a print shows as real, indented Python.
test('the program panel shows for i in range(3): then an indented print("hit")', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['for', 'print', 'assign', 'break', 'tryExcept']))
  await user.click(handCard('for'))
  await user.click(handCard('print'))
  const lines = within(programPanel()).getAllByRole('listitem').map((li) => li.querySelector('code')!.textContent)
  expect(lines).toEqual(['for i in range(3):', '    print("hit")'])
})

// Checks a card that costs more than the Compute left says why and leaves everything as it was.
test('a 2 Compute card with 1 Compute left announces Needs 2 Compute and nothing changes', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['print', 'print', 'squash', 'break', 'assign']))
  await user.click(within(screen.getByRole('group', { name: 'Your hand' })).getAllByRole('button', { name: cardFace(makeCard('print', 'x')).label })[0])
  await user.click(within(screen.getByRole('group', { name: 'Your hand' })).getAllByRole('button', { name: cardFace(makeCard('print', 'x')).label })[0])
  expect(screen.getByText('Compute 1 of 3')).toBeInTheDocument()
  const squash = handCard('squash')
  expect(squash).toHaveAttribute('aria-disabled', 'true')
  expect(squash).toHaveAccessibleName(`${cardFace(makeCard('squash', 'x')).label} Needs 2 Compute`)
  await user.click(squash)
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent('Needs 2 Compute.'))
  expect(screen.getByText('Compute 1 of 3')).toBeInTheDocument()
  expect(handCard('squash')).toBeInTheDocument()
})

// Checks Take back puts the last card back in the hand and gives its Compute back.
test('Take back returns the last card and refunds Compute', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['for', 'print', 'assign', 'break', 'tryExcept']))
  await user.click(handCard('for'))
  await user.click(handCard('print'))
  expect(screen.getByText('Compute 0 of 3')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Take back for i in range(3):' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Take back print("hit")' }))
  expect(screen.getByText('Compute 1 of 3')).toBeInTheDocument()
  expect(handCard('print')).toBeInTheDocument()
  await user.keyboard('{Backspace}')
  expect(screen.getByText('Compute 3 of 3')).toBeInTheDocument()
  expect(within(programPanel()).queryAllByRole('listitem')).toHaveLength(0)
})

// Checks Take back names the last card as its line reads in the program, so after x = 5 a print is taken back as print(x), aloud too, and that a break a def turns into a note keeps its own name.
test('Take back names the line on screen', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['assign', 'print', 'defStrike', 'break', 'tryExcept']))
  await user.click(handCard('assign'))
  await user.click(handCard('print'))
  expect(within(programPanel()).getByText('print(x)')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Take back print(x)' }))
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent('Took back print(x).'))
  await user.keyboard('{Backspace}')
  await user.click(handCard('defStrike'))
  await user.click(handCard('break'))
  expect(screen.getByRole('button', { name: 'Take back break' })).toBeInTheDocument()
})

// Checks number keys play hand cards and carry the shortcut for assistive tech.
test('number keys play the hand card in that place', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['print', 'print', 'print', 'print', 'print']))
  const cards = within(screen.getByRole('group', { name: 'Your hand' })).getAllByRole('button', { name: /Compute/ })
  expect(cards.map((c) => c.getAttribute('aria-keyshortcuts'))).toEqual(['1', '2', '3', '4', '5'])
  expect(cards.map((c) => c.querySelector('.key-hint')!.textContent)).toEqual(['Key 1', 'Key 2', 'Key 3', 'Key 4', 'Key 5'])
  await user.keyboard('2')
  expect(screen.getByText('Compute 2 of 3')).toBeInTheDocument()
})

// Checks End turn plays each step, sends it to the arena, reads it aloud, and lands on the next turn.
test('End turn plays the steps in order and the live region reads each say line', async () => {
  const user = userEvent.setup()
  const { sent } = renderFight(fightWith(['print', 'assign', 'break', 'tryExcept', 'squash']))
  const heard: string[] = []
  const region = screen.getByTestId('live-region')
  const watcher = new MutationObserver(() => {
    if (region.textContent) heard.push(region.textContent)
  })
  watcher.observe(region, { childList: true, characterData: true, subtree: true })
  await user.click(handCard('print'))
  await user.click(screen.getByRole('button', { name: 'End turn' }))
  await waitFor(() => expect(screen.getByText('Turn 2')).toBeInTheDocument(), PLAYBACK_WAIT)
  watcher.disconnect()
  const steps = sent.flatMap((c) => (c.kind === 'step' ? [c.step] : []))
  expect(steps.map((s) => s.kind)).toEqual(['highlight', 'hitBug', 'bugTurn', 'healBug'])
  expect(heard).toEqual(expect.arrayContaining(steps.map((s) => s.say)))
  expect(heard.indexOf(steps[1].say)).toBeLessThan(heard.indexOf(steps[3].say))
  expect(screen.getByText('HP 23 of 24')).toBeInTheDocument()
})

// Checks a second End turn press during playback does not end a second turn.
test('pressing End turn twice during playback ends only one turn', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['print', 'assign', 'break', 'tryExcept', 'squash']))
  await user.click(handCard('print'))
  const endTurn = screen.getByRole('button', { name: 'End turn' })
  await user.click(endTurn)
  expect(endTurn).toHaveAttribute('aria-disabled', 'true')
  await user.click(endTurn)
  await waitFor(() => expect(screen.getByText('Turn 2')).toBeInTheDocument(), PLAYBACK_WAIT)
  await act(() => new Promise((r) => setTimeout(r, 1000)))
  expect(screen.getByText('Turn 2')).toBeInTheDocument()
})

// Checks any key during playback jumps straight to the end of the turn.
test('a key press during playback skips to the end', async () => {
  const user = userEvent.setup()
  const { sent } = renderFight(fightWith(['for', 'print', 'assign', 'break', 'tryExcept']))
  await user.click(handCard('for'))
  await user.click(handCard('print'))
  await user.click(screen.getByRole('button', { name: 'End turn' }))
  await user.keyboard('x')
  await waitFor(() => expect(screen.getByText('Turn 2')).toBeInTheDocument(), { timeout: 300 })
  expect(sent.filter((c) => c.kind === 'step').length).toBeLessThan(9)
  expect(screen.getByText('HP 17 of 24')).toBeInTheDocument()
})

// Checks focus lands on the first card that can be played once the turn has played out.
test('after playback focus is on the first playable card', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['print', 'assign', 'break', 'tryExcept', 'squash']))
  await user.click(handCard('print'))
  await user.click(screen.getByRole('button', { name: 'End turn' }))
  await waitFor(() => expect(screen.getByText('Turn 2')).toBeInTheDocument(), PLAYBACK_WAIT)
  const first = within(screen.getByRole('group', { name: 'Your hand' })).getAllByRole('button', { name: /Compute/ })[0]
  await waitFor(() => expect(first).toHaveFocus())
})

// Checks End turn only becomes the accent button once nothing in the hand can be played.
test('End turn is the accent button only when no card is playable', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['squash', 'print', 'for', 'break', 'if']))
  const endTurn = screen.getByRole('button', { name: 'End turn' })
  expect(document.querySelectorAll('[data-variant="accent"]')).toHaveLength(0)
  await user.click(handCard('squash'))
  await user.click(handCard('print'))
  expect(screen.getByText('Compute 0 of 3')).toBeInTheDocument()
  expect(endTurn).toHaveAttribute('data-variant', 'accent')
  expect(document.querySelectorAll('[data-variant="accent"]')).toHaveLength(1)
})

// Checks a winning turn plays out and then shows the bug report.
test('winning shows the report screen', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['print', 'assign', 'break', 'tryExcept', 'squash'], { bugHp: 3 }))
  await user.click(handCard('print'))
  await user.click(screen.getByRole('button', { name: 'End turn' }))
  expect(await screen.findByRole('heading', { level: 2, name: 'What it did' }, PLAYBACK_WAIT)).toBeInTheDocument()
})

// Checks every hand card is at least the 44 px touch target.
test('hand cards are at least 44 px', () => {
  renderFight(fightWith(['print', 'assign', 'break', 'tryExcept', 'squash']))
  for (const card of within(screen.getByRole('group', { name: 'Your hand' })).getAllByRole('button', { name: /Compute/ })) {
    expect(parseFloat(getComputedStyle(card).minWidth)).toBeGreaterThanOrEqual(44)
    expect(parseFloat(getComputedStyle(card).minHeight)).toBeGreaterThanOrEqual(44)
  }
})

// Checks a slimed card says so on its face and in its name.
test('a jumbled card says it does nothing this turn', () => {
  const state = fightWith(['print', 'assign', 'break', 'tryExcept', 'squash'], { bug: 'syntaxSlug' })
  state.fight!.effects.jumbled = ['c0']
  renderFight(state)
  const card = within(screen.getByRole('group', { name: 'Your hand' })).getByRole('button', { name: /Jumbled by slime: does nothing this turn\.$/ })
  const face = cardFace(makeCard('print', 'x'))
  expect(card).toHaveAccessibleName(`${face.code}${face.spoken} Jumbled by slime: does nothing this turn.`)
})

// Checks the warning is on screen, and read out, for exactly the turn whose first card the null pointer hits.
test('an armed null pointer warns on the turn it hits and not before or after', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['print', 'assign', 'break', 'tryExcept', 'squash'], { bug: 'nullPointerBeetle' }))
  // Ends the turn with no cards and waits for the next one.
  const endTurnInto = async (turn: number) => {
    await user.click(screen.getByRole('button', { name: 'End turn' }))
    await waitFor(() => expect(screen.getByText(`Turn ${turn}`)).toBeInTheDocument(), PLAYBACK_WAIT)
  }
  await endTurnInto(2)
  expect(programPanel()).not.toHaveTextContent(NULL_POINT_WARNING)
  await endTurnInto(3)
  expect(programPanel()).toHaveTextContent(NULL_POINT_WARNING)
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent(NULL_POINT_WARNING))
  await endTurnInto(4)
  expect(programPanel()).not.toHaveTextContent(NULL_POINT_WARNING)
}, 15_000)

// Checks an armed shove is read out at the start of the turn it hits, since the bug's header has moved on to its next move by then.
test('an armed shove is read out on the turn it hits', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['print', 'assign', 'break', 'tryExcept', 'squash'], { bug: 'indentationImp' }))
  expect(screen.getByTestId('live-region')).not.toHaveTextContent(SHOVE_WARNING)
  await user.click(screen.getByRole('button', { name: 'End turn' }))
  await waitFor(() => expect(screen.getByText('Turn 2')).toBeInTheDocument(), PLAYBACK_WAIT)
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent(SHOVE_WARNING))
}, 15_000)

// Checks the reshuffle note shows after a turn that ran the draw pile out.
test('a reshuffle shows the sticky note', () => {
  const state = fightWith(['print', 'assign', 'break', 'tryExcept', 'squash'])
  renderFight({ ...state, notes: ['reshuffled'] })
  expect(screen.getByText('Your draw pile ran out, so your discards were shuffled back in.')).toBeInTheDocument()
})

// Checks a played raise greys the cards after it, says so to screen readers, and the bug's header says it is interrupted.
test('a played raise greys the lines after it and the header says the bug is interrupted', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['raiseInterrupt', 'print', 'assign', 'break', 'squash']))
  expect(screen.queryByText(INTERRUPTED_TEXT)).toBeNull()
  await user.click(handCard('raiseInterrupt'))
  await user.click(handCard('print'))
  const printLine = within(programPanel()).getByText('print("hit")').closest('li')!
  expect(printLine).toHaveAttribute('data-unreached', 'true')
  expect(printLine).toHaveTextContent('never runs')
  expect(within(programPanel()).getByText('raise KeyboardInterrupt').closest('li')).not.toHaveAttribute('data-unreached')
  const intent = screen.getByText(INTERRUPTED_TEXT)
  expect(intent.closest('.intent')!.querySelector('svg[data-icon="interrupted"]')).not.toBeNull()
})

// Checks for h in hits in the hand prints how many items hits has this turn.
test('for h in hits in the hand shows the current hits count', () => {
  renderFight(fightWith(['forHits', 'print', 'print', 'print', 'print']))
  expect(within(screen.getByRole('group', { name: 'Your hand' })).getByText(/hits has 1 item,/)).toBeInTheDocument()
})

// Checks the hand comprehension in the hand shows the cards that would stay in hand if it were played now, and the count drops as other cards leave the hand.
test('the hand comprehension shows the live hand count', async () => {
  const user = userEvent.setup()
  renderFight(fightWith(['sumHand', 'print', 'print', 'print', 'print']))
  const hand = () => within(screen.getByRole('group', { name: 'Your hand' }))
  expect(hand().getByText(/hand has 4 cards: 8 damage/)).toBeInTheDocument()
  await user.keyboard('2')
  expect(screen.getByText('Compute 2 of 3')).toBeInTheDocument()
  expect(hand().getByText(/hand has 3 cards: 6 damage/)).toBeInTheDocument()
})

// Checks a tough room on floor 2 shows the tougher bug everywhere the fight shows it: name, HP and the damage in its intent words.
test("a tough room shows the tougher bug's HP and damage words", async () => {
  let state = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'tough-ui', difficulty: 'student' })
  state = gameReducer({ ...state, screen: 'betweenFloors' }, { type: 'descend' })
  const rooms = state.floor!.rooms.map((r) => (r.id === 'f2-start' ? { ...r, bugId: 'nullPointerBeetle' as const, tough: true } : r))
  state = gameReducer({ ...state, floor: { ...state.floor!, rooms } }, { type: 'enterRoom', roomId: 'f2-start' })
  const tough = toughen(BUGS.nullPointerBeetle)
  renderFight(state)
  expect(screen.getByRole('heading', { level: 1, name: 'Null Pointer Beetle' })).toBeInTheDocument()
  expect(screen.getByText('HP 30 of 30')).toBeInTheDocument()
  expect(screen.getByText(tough.intentText.attack!)).toBeInTheDocument()
  expect(tough.intentText.attack).toBe('Chomps for 8 damage.')
  expect(screen.queryByText(BUGS.nullPointerBeetle.intentText.attack!)).toBeNull()
})

// Builds a shuffled run started with these perks, standing in a card fight against this bug with exactly these cards (uids c0, c1, ...).
function runFightWith(perks: PerkId[], bug: BugDef, ids: CardId[] = ['print', 'assign', 'break', 'tryExcept', 'squash']): GameState {
  const state = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'linter-ui', difficulty: 'student', perks })
  const room = state.floor!.rooms.find((r) => r.id === 'start')!
  const deck = ids.map((id, i) => makeCard(id, `c${i}`))
  const fight = startFight(bug, deck, { hp: state.run!.hp, maxHp: state.run!.maxHp }, createRng('ui'))
  const rooms = state.floor!.rooms.map((r) => (r.id === room.id ? { ...r, bugId: bug.id, tough: false } : r))
  return { ...state, screen: 'fight', floor: { ...state.floor!, rooms }, roomId: room.id, visited: [room.id], fight }
}

// Returns the words of every move line in the bug's header, in order.
function intentLines(): string[] {
  return [...document.querySelectorAll('.bug-header .intent')].map((p) => p.textContent ?? '')
}

// Checks the Linter perk lists the bug's next move and the one after, in words with their own icons, and a run without it lists one.
test('linterShowsTwoIntents', () => {
  renderFight(runFightWith(['linter'], BUGS.indentationImp))
  const imp = BUGS.indentationImp.intentText
  expect(intentLines()).toEqual([`Next move: ${imp.shove}`, `After that: ${imp.attack}`])
  const after = screen.getByText(imp.attack!).closest('.intent')!
  expect(after.querySelector('svg[data-icon="attack"]')).not.toBeNull()
  cleanup()
  renderFight(runFightWith([], BUGS.indentationImp))
  expect(intentLines()).toEqual([`Next move: ${imp.shove}`])
  expect(screen.queryByText(imp.attack!)).toBeNull()
})

// Checks the Linter shows the rats' race both times, since they only ever race, in its own words.
test('the Linter shows the rats racing twice', () => {
  renderFight(runFightWith(['linter'], BUGS.raceConditionRats))
  const race = BUGS.raceConditionRats.intentText.race!
  expect(intentLines()).toEqual([`Next move: ${race}`, `After that: ${race}`])
})

// Checks a raise with the Linter: the next move is the skip, and the move after it is the one the bug skipped, not the one after that.
test('the Linter after a played raise shows the skip and then the skipped move', async () => {
  const user = userEvent.setup()
  renderFight(runFightWith(['linter'], BUGS.indentationImp, ['raiseInterrupt', 'print', 'assign', 'break', 'squash']))
  await user.click(handCard('raiseInterrupt'))
  const imp = BUGS.indentationImp.intentText
  expect(intentLines()).toEqual([`Next move: ${INTERRUPTED_TEXT}`, `After that: ${imp.shove}`])
  expect(screen.getByText(imp.shove!).closest('.intent')!.querySelector('svg[data-icon="shove"]')).not.toBeNull()
})

// Checks the Linter in a tough floor 2 room shows the tougher damage in both moves' words.
test("the Linter shows a tough room's tougher words", () => {
  let state = gameReducer(initialGame(structuredClone(DEFAULT_SAVE), false), { type: 'startRun', seed: 'tough-ui', difficulty: 'student', perks: ['linter'] })
  state = gameReducer({ ...state, screen: 'betweenFloors' }, { type: 'descend' })
  const rooms = state.floor!.rooms.map((r) => (r.id === 'f2-start' ? { ...r, bugId: 'typoTermite' as const, tough: true } : r))
  state = gameReducer({ ...state, floor: { ...state.floor!, rooms } }, { type: 'enterRoom', roomId: 'f2-start' })
  const tough = toughen(BUGS.typoTermite)
  renderFight(state)
  expect(intentLines()).toEqual([`Next move: ${plainWords(tough.intentText.rename!)}`, `After that: ${tough.intentText.attack}`])
  expect(tough.intentText.attack).toBe('Nibbles you for 7 damage.')
})


// Checks the Ogre's Topple shows in the header with the plates the player carries right now and their total, with its own icon.
test("the Ogre's Topple words use the live plates", () => {
  const state = runFightWith([], BUGS.stackOverflowOgre)
  const fight = structuredClone(state.fight!)
  fight.bug.intentIndex = 2
  fight.player.plates = 2
  renderFight({ ...state, fight })
  const words = 'Topple: 4 damage for each of your 2 plates (8).'
  expect(toppleText(fight)).toBe(words)
  expect(intentLines()).toEqual([`Next move: ${words}`])
  expect(screen.getByText(words).closest('.intent')!.querySelector('svg[data-icon="topple"]')).not.toBeNull()
})

// Checks an armed Vanish is warned about in the program panel and read out on the turn it hits, and is gone the turn after.
test('an armed Vanish is warned about on the turn it hits', async () => {
  const user = userEvent.setup()
  renderFight(runFightWith([], BUGS.heisenbug))
  expect(screen.getByText(BUGS.heisenbug.intentText.vanish!).closest('.intent')!.querySelector('svg[data-icon="vanish"]')).not.toBeNull()
  expect(programPanel()).not.toHaveTextContent(VANISH_WARNING)
  await user.click(screen.getByRole('button', { name: 'End turn' }))
  await waitFor(() => expect(screen.getByText('Turn 2')).toBeInTheDocument(), PLAYBACK_WAIT)
  expect(programPanel()).toHaveTextContent(VANISH_WARNING)
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent(VANISH_WARNING))
  await user.click(screen.getByRole('button', { name: 'End turn' }))
  await waitFor(() => expect(screen.getByText('Turn 3')).toBeInTheDocument(), PLAYBACK_WAIT)
  expect(programPanel()).not.toHaveTextContent(VANISH_WARNING)
}, 15_000)

// Returns the player's panel.
function youPanel(): HTMLElement {
  return screen.getByRole('region', { name: 'You' })
}

// Checks the plate pile says its count in words beside a drawn stack that is only decoration: "2 plates", "1 plate", and nothing at all with no plates.
test('platePileShowsCountInWords', () => {
  const state = runFightWith([], BUGS.stackOverflowOgre)
  const two = structuredClone(state.fight!)
  two.player.plates = 2
  renderFight({ ...state, fight: two })
  const pile = within(youPanel()).getByText('2 plates')
  const stack = pile.closest('.plate-pile')!.querySelector('svg')!
  expect(stack.getAttribute('aria-hidden')).toBe('true')
  expect(stack.querySelectorAll('[data-plate]')).toHaveLength(2)
  cleanup()
  const one = structuredClone(state.fight!)
  one.player.plates = 1
  renderFight({ ...state, fight: one })
  expect(within(youPanel()).getByText('1 plate')).toBeInTheDocument()
  cleanup()
  renderFight(state)
  expect(youPanel().querySelector('.plate-pile')).toBeNull()
  expect(youPanel()).not.toHaveTextContent(/plate/)
})

// Checks the pile keeps up with the turn as it plays: a Stack adds a plate in words before the playback ends, and a Topple takes the pile away.
test('the plate pile steps with the playback', async () => {
  const user = userEvent.setup()
  const state = runFightWith([], BUGS.stackOverflowOgre)
  const fight = structuredClone(state.fight!)
  fight.player.plates = 2
  fight.bug.intentIndex = 1
  renderFight({ ...state, fight })
  expect(within(youPanel()).getByText('2 plates')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'End turn' }))
  await waitFor(() => expect(within(youPanel()).getByText('3 plates')).toBeInTheDocument(), PLAYBACK_WAIT)
  await waitFor(() => expect(screen.getByText('Turn 2')).toBeInTheDocument(), PLAYBACK_WAIT)
  await user.click(screen.getByRole('button', { name: 'End turn' }))
  await waitFor(() => expect(screen.getByText('Turn 3')).toBeInTheDocument(), PLAYBACK_WAIT)
  expect(youPanel().querySelector('.plate-pile')).toBeNull()
}, 15_000)

// Returns the declarations of one rule in a style sheet, found by its exact selector, or an empty string when there is no such rule.
function cssRule(file: string, selector: string): string {
  const css = readFileSync(file, 'utf8')
  const start = css.indexOf(`\n${selector} {`)
  return start === -1 ? '' : css.slice(start, css.indexOf('}', start))
}

// Checks the program panel keeps the four spaces program.ts writes before a body line, which a browser would fold away in normal text, and still wraps a long line at its spaces.
test('the program lines keep their leading spaces', () => {
  expect(cssRule('src/screens/fight/fight.css', '.program-lines code')).toMatch(/white-space:\s*pre-wrap;/)
})

// Returns the program panel's lines that stay shown when the panel is folded on a phone, as their visible numbers and code.
function foldedView(): string[] {
  return within(programPanel())
    .getAllByRole('listitem')
    .filter((li) => li.dataset.fold !== 'out')
    .map((li) => `${li.getAttribute('value')}. ${li.querySelector('code')!.textContent}`)
}

// Renders the program panel alone for these cards, as the fight would show it with no playback.
function panelFor(ids: CardId[]): void {
  const cards = ids.map((id, i) => makeCard(id, `p${i}`))
  render(<ProgramPanel lines={programLines(cards)} current={null} takeBackCode={null} playing={false} nullPointed={false} vanished={false} onTakeBack={() => undefined} />)
}

// Checks a for card played last folds to its header and the pass under it, not to a bare pass, with real line numbers.
test('a folded program shows a lone for with its pass, not pass alone', () => {
  panelFor(['for'])
  expect(foldedView()).toEqual(['1. for i in range(3):', '2.     pass'])
})

// Checks a print under a loop folds to the loop header and the print, so the strip says the print runs in the loop.
test('a folded program shows the newest line under the loop that holds it', () => {
  panelFor(['print', 'for', 'print'])
  expect(foldedView()).toEqual(['2. for i in range(3):', '3.     print("hit")'])
})

// Checks three prints fold to the third with its own number, and the toggle says how many lines there are.
test('a folded program keeps real line numbers and the toggle counts the lines', () => {
  panelFor(['print', 'print', 'print'])
  expect(foldedView()).toEqual(['3. print("hit")'])
  expect(within(programPanel()).getByRole('button', { name: 'Show all 3 lines' })).toHaveAttribute('aria-expanded', 'false')
})

// Checks a try played last folds to try and the pass in it, not to the except lines the try adds after.
test('a folded program shows a lone try with its pass, not the except lines', () => {
  panelFor(['print', 'tryExcept'])
  expect(foldedView()).toEqual(['2. try:', '3.     pass'])
})

// Checks the folding rule itself: the lines kept are the newest card's line, the headers around it and its own empty body.
test('foldKeeps keeps the newest card line, its headers and its own pass', () => {
  const lines = programLines(['print', 'for', 'if', 'print'].map((id, i) => makeCard(id as CardId, `k${i}`)))
  expect([...foldKeeps(lines, null)].sort()).toEqual([1, 2, 3])
  expect([...foldKeeps(lines, 0)]).toEqual([0])
  expect([...foldKeeps([], null)]).toEqual([])
})

// Checks a hand card keeps a comparison such as bug.hp < 10 in one unbreakable piece, while its words still read as one line of code.
test('card code keeps each comparison in one piece', () => {
  expect(codeChunks('if bug.hp < 10:')).toEqual(['if', 'bug.hp < 10:'])
  expect(codeChunks('if x is not None:')).toEqual(['if', 'x is not None:'])
  expect(codeChunks('print("hit")')).toEqual(['print("hit")'])
  expect(codeChunks('bug.hp -= sum([3 for c in hand])')).toEqual(['bug.hp -= sum([3', 'for', 'c', 'in', 'hand])'])
  renderFight(fightWith(['if', 'print', 'assign', 'break', 'for']))
  const code = handCard('if').querySelector('.card-code')!
  expect(code.textContent).toBe(cardFace(makeCard('if', 'x')).code)
  expect(code.querySelectorAll('.code-chunk').length).toBe(codeChunks(cardFace(makeCard('if', 'x')).code).length)
})

// Checks hand cards never break their code inside a token: no break anywhere in the code, pieces that never wrap, and a card that grows to its longest piece.
test('hand card code wraps only between pieces', () => {
  expect(cssRule('src/screens/fight/fight.css', '.hand .card-code')).toMatch(/overflow-wrap:\s*normal;/)
  expect(cssRule('src/screens/fight/fight.css', '.hand .code-chunk')).toMatch(/white-space:\s*nowrap;/)
  expect(cssRule('src/screens/fight/fight.css', '.hand .card')).toMatch(/width:\s*min-content;/)
})

// Checks the arena's caps grow with the text size once: a rem is already the text size times 18 px, so a cap that also multiplies by the text size would grow with its square and squeeze a laptop's arena at text size 1.5. A laptop keeps the caps it had before the screen audit, which never asked to change them; a phone keeps its pixel floors.
test('the arena caps scale with the text size once', () => {
  const css = readFileSync('src/screens/fight/fight.css', 'utf8')
  const caps = [...css.matchAll(/max-height:\s*([^;]+);/g)].map((m) => m[1]).filter((value) => value.includes('100svh'))
  expect(caps.length).toBeGreaterThanOrEqual(7)
  for (const cap of caps) expect(cap).not.toMatch(/text-scale/)
  const wide = css.slice(css.indexOf('@media (min-width: 48rem) {'))
  expect(wide).toMatch(/\.arena \{\s*max-height: max\(6rem, 100svh - 21\.5rem\);/)
  expect(wide).toMatch(/\.fight:has\(\.dev-note\) \.arena \{\s*max-height: max\(5\.5rem, 100svh - 30\.5rem\);/)
  expect(wide).toMatch(/\.fight:has\(\.intent-after\) \.arena \{\s*max-height: max\(5\.5rem, 100svh - 24rem\);/)
  expect(cssRule('src/screens/fight/fight.css', '.arena')).toMatch(/max-height: max\(80px, 100svh - 30rem\);/)
})
