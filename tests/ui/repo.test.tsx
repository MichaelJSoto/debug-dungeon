/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.9
 * Intent: Checks The Repo: the perk shelf (name, words, price and Buy, or Owned), buying and the refusal note (shown and read out), Buy off with the fixed note while a run is saved (Review Focus 3), the reference cards in tier order with each example line holding its own indent (its spaces apart from its code, so the example rebuilds from each line's --indent and code) and unproved ones dashed and pointing at their bug, the empty state, the one accent, where focus goes, and the ways in from the title, a bug report and the end of a run.
 * Decision: The Repo is a lazy part of the app, so every test waits for its Perks heading before looking, the way a player waits for it to draw. Saves and run logs are made through the same pure reducers the page uses and handed to the app as stored data, which is what a reload does. Version 1.3 (stage 5): a bug report's tier can now be 7 before The Repo has a tier 7 card (Task 7 adds it), so the concept link test names this report's tier as a Repo tier; the report it opens is a floor 1 one. Version 1.4 (stage 5, Task 7): The Repo holds seven reference cards now; a proved tier 7 card is rebuilt line by line like the others, its blank lines between the three examples included. Version 1.5 (stage 5, Task 11): a refusal is read out once: the app's live region says the note and the note beside the perk is not a second live region, for each press. Version 1.6 (stage 6, Task 11): a Buy the bank can't cover is off, dashed and says how much more it needs, a press still says why, the mid-run empty note says to finish the run, and the report's link reads See how to prove while the tier isn't proved. Version 1.7 (stage 6, Task 11 fix round 1): opened mid-run from a report, a card whose tier this run has proved says it joins your cards when the run ends in place of how to prove it, the first day's tiers included from its last report; a tier neither proved keeps how to prove it, a banked one keeps its card, and from the title no card says it. Version 1.8 (stage 6, Task 11 fix round 2): mid-run, the count above the cards adds the tiers this run proved that the save hasn't banked, as 1 of 7 concepts proved, 1 more when this run ends, and 0 of 7 concepts proved, 3 more when this run ends on the first day's boss report. Version 1.9 (stage 7): a perk's name is set larger than its price, and the price isn't bold.
 */
import { readFileSync } from 'node:fs'
import { render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, test } from 'vitest'
import App from '../../src/App.tsx'
import { appReducer } from '../../src/app/appState.ts'
import type { ArenaHandle } from '../../src/arena/types.ts'
import { BUG_REPORTS } from '../../src/content/bugReports.ts'
import { PERKS, PERKS_AFTER_RUN_NOTE, PERK_SHORT_NOTE } from '../../src/content/perkWords.ts'
import { REFERENCE_CARDS, TIER_PROVER } from '../../src/content/reference.ts'
import { PERK_IDS } from '../../src/core/perks.ts'
import type { PerkId } from '../../src/core/perks.ts'
import { DEFAULT_SAVE } from '../../src/core/save.ts'
import type { SaveData } from '../../src/core/save.ts'
import { gameReducer, initialGame } from '../../src/game/flow.ts'
import type { GameState } from '../../src/game/flow.ts'
import { writeRunLog } from '../../src/game/runLog.ts'
import { TIER_NAMES, bugName } from '../../src/screens/between/words.ts'
import { memoryStorage, storedSave } from './support/memoryStorage.ts'

/** The fixed empty state words from the spec. */
const EMPTY_NOTE = 'Nothing proved yet. Start your first day, and the concepts you prove will show up here.'

/** Text matchers skip the live region, which repeats lines for screen readers. */
const NOT_SHOWN = '.visually-hidden, script, style'

// Builds the stored save of a returning player with these proved tiers, this bank and these perks.
function stored(provedTiers: number[], bankedBounty: number, perks: PerkId[] = []): Record<string, string> {
  const base = storedSave(provedTiers)
  const save = JSON.parse(base['debug-dungeon:save:v2']) as SaveData
  return { 'debug-dungeon:save:v2': JSON.stringify({ ...save, bankedBounty, perks }) }
}

// Reads the save the app last wrote.
function savedData(storage: Storage): SaveData {
  return JSON.parse(storage.getItem('debug-dungeon:save:v2')!) as SaveData
}

// Lists the accent buttons on the page by their names.
function accentButtons(): string[] {
  return screen
    .getAllByRole('button')
    .filter((b) => b.dataset.variant === 'accent')
    .map((b) => b.textContent ?? '')
}

// Opens The Repo from the title and waits for its shelf to draw.
async function openFromTitle(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Go to The Repo' }))
  await screen.findByRole('heading', { level: 2, name: 'Perks' })
}

// Finds a perk's row on the shelf by the perk's name.
function perkRow(name: string): HTMLElement {
  return screen.getByRole('heading', { level: 3, name }).closest('li')!
}

// Finds a reference card by its tier's name.
function referenceCard(tier: keyof typeof REFERENCE_CARDS): HTMLElement {
  const list = screen.getByRole('list', { name: 'Reference cards' })
  return within(list).getByRole('heading', { level: 3, name: TIER_NAMES[tier] }).closest('li')!
}

// Stands the player on the bug report after the start fight of a seeded run, with the given bank.
function onReport(bankedBounty = 0): GameState {
  const save = { ...structuredClone(DEFAULT_SAVE), provedTiers: [], perks: [], bankedBounty }
  const s = gameReducer(gameReducer(initialGame(save, false), { type: 'startRun', seed: 'repo-ui', difficulty: 'student' }), {
    type: 'enterRoom',
    roomId: 'start',
  })
  const bugId = s.floor!.rooms.find((r) => r.id === 'start')!.bugId!
  return { ...s, screen: 'report', fight: null, report: { bugId, bounty: 10, provedTiers: [], bonuses: [] } }
}

// Stands in for the Phaser arena.
const arena = async (): Promise<ArenaHandle> => ({ send: () => undefined, destroy: () => undefined })

// Checks the shelf lists every perk with its name, words and price, and Buy, or Owned for a perk the save has.
test('the perk shelf shows name, words, price and Buy, or Owned', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage({ initial: stored([1, 2, 3], 100, ['warmCache']) })} />)
  await openFromTitle(user)
  for (const id of PERK_IDS) {
    const row = perkRow(PERKS[id].name)
    expect(within(row).getByText(PERKS[id].text)).toBeInTheDocument()
    if (id === 'warmCache') {
      expect(within(row).getByText('Owned')).toBeInTheDocument()
      expect(within(row).queryByRole('button')).toBeNull()
      expect(within(row).queryByText(/Bug Bounty$/)).toBeNull()
    } else {
      const buy = within(row).getByRole('button', { name: `Buy ${PERKS[id].name}` })
      expect(buy).toBeEnabled()
      expect(buy).toHaveAccessibleDescription(`${PERKS[id].price} Bug Bounty`)
    }
  }
  expect(screen.getByText('Bug Bounty banked: 100', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(screen.queryByText(PERKS_AFTER_RUN_NOTE)).toBeNull()
})

// Checks Buy spends the bank, marks the perk Owned with focus on it, and keeps it in the save.
test('Buy spends banked Bug Bounty and the perk shows Owned', async () => {
  const user = userEvent.setup()
  const storage = memoryStorage({ initial: stored([1, 2, 3], 100) })
  render(<App storage={storage} />)
  await openFromTitle(user)
  await user.click(screen.getByRole('button', { name: 'Buy Extra RAM' }))
  const owned = within(perkRow('Extra RAM')).getByText('Owned')
  await waitFor(() => expect(owned).toHaveFocus())
  expect(screen.getByText('Bug Bounty banked: 40', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(savedData(storage)).toMatchObject({ bankedBounty: 40, perks: ['extraRam'] })
})

// Checks a perk the bank can't cover is refused with the fixed note beside it, the note is read out through the live region, and nothing is spent.
test('too little banked Bug Bounty shows the refusal note', async () => {
  const user = userEvent.setup()
  const storage = memoryStorage({ initial: stored([1, 2, 3], 10) })
  render(<App storage={storage} />)
  await openFromTitle(user)
  expect(screen.queryByText(PERK_SHORT_NOTE)).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Buy Linter' }))
  const note = within(perkRow('Linter')).getByText(PERK_SHORT_NOTE).closest('.note')!
  expect(note).toHaveTextContent(PERK_SHORT_NOTE)
  expect(note.textContent).not.toMatch(/\u2014/)
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent(PERK_SHORT_NOTE))
  expect(screen.getByText('Bug Bounty banked: 10', { ignore: NOT_SHOWN })).toBeInTheDocument()
  expect(savedData(storage)).toMatchObject({ bankedBounty: 10, perks: [] })
})

// Lists the live regions on the page (status roles and aria-live areas) whose words hold the refusal note.
function regionsSayingShort(): Element[] {
  return [...document.querySelectorAll('[role="status"], [role="alert"], [aria-live]')].filter((el) => el.textContent?.includes(PERK_SHORT_NOTE))
}

// Checks a refusal reaches screen readers once: the app's live region says the note, and the note shown beside the perk is not a second live region, so each refusal is one message.
test('repoShortNoteAnnouncedOnce', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage({ initial: stored([1, 2, 3], 10) })} />)
  await openFromTitle(user)
  await user.click(screen.getByRole('button', { name: 'Buy Linter' }))
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent(PERK_SHORT_NOTE))
  expect(within(perkRow('Linter')).getByText(PERK_SHORT_NOTE)).toBeVisible()
  expect(regionsSayingShort()).toEqual([screen.getByTestId('live-region')])
  await user.click(screen.getByRole('button', { name: 'Buy Linter' }))
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent(PERK_SHORT_NOTE))
  expect(regionsSayingShort()).toEqual([screen.getByTestId('live-region')])
})

// Checks Review Focus 3: with a run saved for Continue, every Buy is off with the fixed note, nothing is spent, and Continue run still takes the player back into the run.
test('with a run saved, Buy is off with the fixed note and the run still continues', async () => {
  const user = userEvent.setup()
  const initial = stored([1, 2, 3], 200)
  const save = JSON.parse(initial['debug-dungeon:save:v2']) as SaveData
  let app = appReducer({ game: initialGame(save, false), log: null }, { type: 'startRun', seed: 'repo-saved', difficulty: 'student', perks: [] })
  app = appReducer(app, { type: 'enterRoom', roomId: 'start' })
  const storage = memoryStorage({ initial })
  writeRunLog(storage, appReducer(app, { type: 'toTitle' }).log!)
  render(<App storage={storage} arena={arena} />)
  await openFromTitle(user)
  expect(screen.getByText(PERKS_AFTER_RUN_NOTE)).toBeInTheDocument()
  for (const id of PERK_IDS) expect(screen.getByRole('button', { name: `Buy ${PERKS[id].name}` })).toBeDisabled()
  expect(screen.queryByText(PERK_SHORT_NOTE)).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Back to the title' }))
  await user.click(await screen.findByRole('button', { name: 'Continue run' }))
  const bugId = app.game.floor!.rooms.find((r) => r.id === 'start')!.bugId!
  expect(await screen.findByRole('heading', { level: 1, name: bugName(bugId) })).toBeInTheDocument()
  expect(savedData(storage)).toMatchObject({ bankedBounty: 200, perks: [] })
})

// Checks the reference cards come in tier order: proved ones with their words and example (rebuilt from each line's --indent and code, tier 7's blank lines between its three examples included), the rest dashed and naming the bug that proves them.
test('reference cards in tier order, unproved ones dashed with their bug', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage({ initial: stored([1, 2, 4, 7], 0) })} />)
  await openFromTitle(user)
  const list = screen.getByRole('list', { name: 'Reference cards' })
  const names = within(list)
    .getAllByRole('heading', { level: 3 })
    .map((h) => h.textContent)
  expect(names).toEqual(['Basics', 'Decisions', 'Loops', 'Lists', 'Functions', 'Errors', 'Deeper'])
  expect(screen.getByText('4 of 7 concepts proved')).toBeInTheDocument()
  for (const tier of [1, 2, 4, 7] as const) {
    const card = referenceCard(tier)
    expect(card).toHaveAttribute('data-proved', 'true')
    expect(within(card).getByText(REFERENCE_CARDS[tier].concepts)).toBeInTheDocument()
    const lines = [...card.querySelectorAll<HTMLElement>('pre code .ref-line')]
    expect(lines.map((line) => line.textContent).join('\n')).toBe(REFERENCE_CARDS[tier].example)
    for (const line of lines) expect(line.style.getPropertyValue('--indent')).toBe(`${/^ */.exec(line.textContent!)![0].length}ch`)
    const codes = lines.map((line) => line.querySelector('.ref-code')!.textContent!)
    for (const code of codes) expect(code).not.toMatch(/^ /)
    expect(lines.map((line, i) => ' '.repeat(parseInt(line.style.getPropertyValue('--indent'))) + codes[i]).join('\n')).toBe(REFERENCE_CARDS[tier].example)
    expect(within(card).queryByText(/Prove this by beating/)).toBeNull()
  }
  for (const tier of [3, 5, 6] as const) {
    const card = referenceCard(tier)
    expect(card).toHaveAttribute('data-proved', 'false')
    expect(within(card).getByText(`Prove this by beating ${TIER_PROVER[tier]}.`)).toBeInTheDocument()
    expect(card.querySelector('pre')).toBeNull()
  }
  expect(screen.queryByText(EMPTY_NOTE)).toBeNull()
})

// Checks a player with nothing proved sees the empty state's fixed words and every card still says where to prove it.
test('the empty state shows its fixed words', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage()} />)
  await openFromTitle(user)
  expect(screen.getByText(EMPTY_NOTE)).toBeInTheDocument()
  expect(screen.getByText('0 of 7 concepts proved')).toBeInTheDocument()
  expect(screen.getByText('Bug Bounty banked: 0', { ignore: NOT_SHOWN })).toBeInTheDocument()
  const list = screen.getByRole('list', { name: 'Reference cards' })
  expect(within(list).getAllByText(/^Prove this by beating /)).toHaveLength(7)
})

// Checks The Repo has one accent, Back to the title, with focus on its heading, and Back returns to the title.
test('The Repo has one accent and Back returns to the title', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage({ initial: stored([1, 2, 3], 100) })} />)
  await openFromTitle(user)
  const heading = screen.getByRole('heading', { level: 1, name: 'The Repo' })
  await waitFor(() => expect(heading).toHaveFocus())
  expect(accentButtons()).toEqual(['Back to the title'])
  await user.click(screen.getByRole('button', { name: 'Back to the title' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Debug Dungeon' })).toBeInTheDocument()
})

// Checks a report's concept link opens The Repo at that tier's card with focus on it, Buy off mid-run, and Back returns to the report.
test("a report's concept link opens The Repo at that tier", async () => {
  const user = userEvent.setup()
  const state = onReport(500)
  const tier = BUG_REPORTS[state.report!.bugId].tier
  render(<App storage={memoryStorage()} initial={state} arena={arena} />)
  await user.click(screen.getByRole('button', { name: `See how to prove ${TIER_NAMES[tier]}` }))
  await screen.findByRole('heading', { level: 2, name: 'Perks' })
  const cardHeading = within(referenceCard(tier as keyof typeof REFERENCE_CARDS)).getByRole('heading', { level: 3 })
  await waitFor(() => expect(cardHeading).toHaveFocus())
  expect(screen.getByText(PERKS_AFTER_RUN_NOTE)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Buy Extra RAM' })).toBeDisabled()
  expect(accentButtons()).toEqual(['Back to the bug report'])
  await user.click(screen.getByRole('button', { name: 'Back to the bug report' }))
  expect(await screen.findByRole('heading', { level: 2, name: 'The fix' })).toBeInTheDocument()
})

// Checks the end of a run offers The Repo as a plain button, and The Repo goes back to the title, not the finished run.
test('the run end opens The Repo and Back goes to the title', async () => {
  const user = userEvent.setup()
  const s = onReport()
  const ended: GameState = { ...s, screen: 'runEnd', run: { ...s.run!, hp: 0 }, outcome: 'lost', banked: 0 }
  render(<App storage={memoryStorage()} initial={ended} arena={arena} />)
  const go = screen.getByRole('button', { name: 'Go to The Repo' })
  expect(go).toHaveAttribute('data-variant', 'plain')
  expect(accentButtons()).toEqual(['New run'])
  await user.click(go)
  await screen.findByRole('heading', { level: 2, name: 'Perks' })
  expect(screen.queryByText(PERKS_AFTER_RUN_NOTE)).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Back to the title' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Debug Dungeon' })).toBeInTheDocument()
})

// Checks a Buy the bank can't cover looks off (dashed, soft) and says in words how much more it needs, while a press still says why; a Buy the bank covers stays plain.
test('a Buy the bank cannot cover looks off and says how much more it needs', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage({ initial: stored([1, 2, 3], 65) })} />)
  await openFromTitle(user)
  const linter = screen.getByRole('button', { name: 'Buy Linter' })
  expect(linter).toHaveAttribute('aria-disabled', 'true')
  expect(within(perkRow('Linter')).getByText('Needs 15 more')).toBeInTheDocument()
  expect(linter).toHaveAccessibleDescription('80 Bug Bounty Needs 15 more')
  const ram = screen.getByRole('button', { name: 'Buy Extra RAM' })
  expect(ram).not.toHaveAttribute('aria-disabled')
  expect(within(perkRow('Extra RAM')).queryByText(/^Needs/)).toBeNull()
  await user.click(linter)
  await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent(PERK_SHORT_NOTE))
})

// Checks a perk's name reads before its price: the name is the larger of the two and the price isn't bold.
test('a perk name stands out more than its price', () => {
  const css = readFileSync('src/screens/repo/repo.css', 'utf8')
  const name = css.match(/\n\.repo-perk h3 \{[^}]*\}/)![0]
  const price = css.match(/\n\.repo-price \{[^}]*\}/)![0]
  expect(Number(/font-size: ([\d.]+)rem/.exec(name)![1])).toBeGreaterThanOrEqual(1.2)
  expect(price).not.toMatch(/font-weight: 700/)
  expect(price).not.toMatch(/font-size/)
})

// Checks the stylesheet draws a Buy the bank can't cover like one that is off: dashed and soft.
test('a short Buy is drawn dashed and soft', () => {
  const css = readFileSync('src/screens/repo/repo.css', 'utf8')
  expect(css).toMatch(/\.repo-perk \.btn\[aria-disabled='true'\][^{]*\{[^}]*border-style: dashed;/)
})

/** The line on a card the run in hand has proved but the save hasn't banked yet. */
const THIS_RUN_LINE = 'You proved this on this run. It joins your cards when the run ends.'

// Checks The Repo opened mid-run from a report says a tier this run has proved joins the cards when the run ends, in place of how to prove it; a tier neither proved keeps how to prove it, and a banked tier keeps its card.
test('mid-run, a tier this run proved says it joins your cards when the run ends', async () => {
  const user = userEvent.setup()
  const s = onReport(0)
  const tier = BUG_REPORTS[s.report!.bugId].tier as keyof typeof REFERENCE_CARDS
  const banked = tier === 1 ? 2 : 1
  const state = { ...s, save: { ...s.save, provedTiers: [banked] }, run: { ...s.run!, provedTiers: [tier] }, report: { ...s.report!, provedTiers: [tier] } }
  render(<App storage={memoryStorage()} initial={state} arena={arena} />)
  await user.click(screen.getByRole('button', { name: `See the ${TIER_NAMES[tier]} card, yours when this run ends` }))
  await screen.findByRole('heading', { level: 2, name: 'Perks' })
  const card = referenceCard(tier)
  expect(within(card).getByText(THIS_RUN_LINE)).toBeInTheDocument()
  expect(within(card).queryByText(/^Prove this by beating/)).toBeNull()
  await waitFor(() => expect(within(card).getByRole('heading', { level: 3 })).toHaveFocus())
  expect(screen.getByText('1 of 7 concepts proved, 1 more when this run ends')).toBeInTheDocument()
  expect(within(referenceCard(banked)).queryByText(THIS_RUN_LINE)).toBeNull()
  expect(within(referenceCard(banked)).queryByText(/^Prove this by beating/)).toBeNull()
  const other = ([1, 2, 3, 4, 5, 6, 7] as const).find((t) => t !== tier && t !== banked)!
  expect(within(referenceCard(other)).getByText(`Prove this by beating ${TIER_PROVER[other]}.`)).toBeInTheDocument()
  expect(within(referenceCard(other)).queryByText(THIS_RUN_LINE)).toBeNull()
})

// Checks The Repo opened from the first day's Logic Bomb report says Basics, Decisions and Loops join the cards when the run ends, as the report's Concepts proved line says.
test("from the first day's boss report, the first day's tiers say they join your cards when the run ends", async () => {
  const user = userEvent.setup()
  const s = gameReducer(initialGame({ ...structuredClone(DEFAULT_SAVE), provedTiers: [] }, false), { type: 'startTutorial' })
  const state: GameState = { ...s, roomId: 'boss', screen: 'report', report: { bugId: 'logicBomb', bounty: 30, provedTiers: [2, 3], bonuses: [] } }
  render(<App storage={memoryStorage()} initial={state} arena={arena} />)
  await user.click(screen.getByRole('button', { name: `See the ${TIER_NAMES[2]} card, yours when this run ends` }))
  await screen.findByRole('heading', { level: 2, name: 'Perks' })
  for (const tier of [1, 2, 3] as const) expect(within(referenceCard(tier)).getByText(THIS_RUN_LINE)).toBeInTheDocument()
  expect(screen.getByText('0 of 7 concepts proved, 3 more when this run ends')).toBeInTheDocument()
  expect(within(referenceCard(4)).getByText(`Prove this by beating ${TIER_PROVER[4]}.`)).toBeInTheDocument()
})

// Checks The Repo opened from the title, with no run in hand, never says a card joins at the run's end.
test('from the title no card says it joins when the run ends', async () => {
  const user = userEvent.setup()
  render(<App storage={memoryStorage({ initial: stored([1, 2], 0) })} />)
  await openFromTitle(user)
  expect(screen.queryByText(THIS_RUN_LINE)).toBeNull()
})

// Checks The Repo opened in the middle of a run with nothing proved points at finishing the run, not at a first day the player may be in.
test('mid-run with nothing proved, the empty note says to finish this run', async () => {
  const user = userEvent.setup()
  const state = onReport(0)
  const tier = BUG_REPORTS[state.report!.bugId].tier
  render(<App storage={memoryStorage()} initial={state} arena={arena} />)
  await user.click(screen.getByRole('button', { name: `See how to prove ${TIER_NAMES[tier]}` }))
  await screen.findByRole('heading', { level: 2, name: 'Perks' })
  expect(screen.getByText('Finish this run, and the concepts you prove show up here.')).toBeInTheDocument()
  expect(screen.queryByText(EMPTY_NOTE)).toBeNull()
})
