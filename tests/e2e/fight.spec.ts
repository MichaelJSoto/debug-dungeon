/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.8
 * Intent: Checks the card fight screen in a real browser on laptop, tablet and phone sizes: the layout fits, the arena draws, a turn plays out, and a screenshot is kept of each; with the Linter perk, the taller bug header still leaves a card and End turn on screen; and the UnboundLocalError word that floats over the bug fits the arena on a 360 px phone.
 * Decision: The fight test page opens the real app on the tutorial's moth fight, so these checks run through the real game flow, the real Phaser arena and the site's Content Security Policy. The fight screen now loads on its own after the page, so a key press waits for the moth's note and a playable card first; a player can't press before the screen is there, and a press sent earlier would be lost. Version 1.4 (stage 6, Task 8): the UnboundLocalError word is drawn on the arena's canvas, which clips anything past its edges, so it is measured from the box the arena writes on its canvas in a test build, turned into page pixels by the canvas's own place on the page. It runs on the two phone projects, Chrome and Safari's WebKit, at 360 by 640, where the arena is smallest, plain and with the Linter's taller header, at text size 1 and 1.5. The iPhone project runs only the checks named in IPHONE_TESTS; the rest of the fight is checked in Chrome at every size. Version 1.5 (stage 6, Task 11): the screen audit's fight fixes are measured here: the program panel keeps its lines' leading spaces, no piece of a hand card's code wraps over two lines or runs past its card at 360 px plain and at text size 1.5, the first card shows above End turn's bar on a 500 px phone with the senior dev's note open and at text size 1.5, and a 768 by 1024 tablet keeps End turn on screen with the note open. Version 1.6 (stage 6, Task 11 fix round 1): a 1280 by 800 laptop at text size 1.5 keeps the arena height it had before the audit, with the note open and put away, since the caps once multiplied by the text size twice and dropped it to its floor. Version 1.7 (stage 6): at four phone sizes the cards show under both of the moth's notes, the picture is back above them while a turn plays, and the usual order returns once the note is put away. Version 1.8 (stage 7): phones at the largest text are measured with each note open and put away, on an iPhone too, and a lifted card with its focus outline must fit inside the scrolling hand. Only the bug's HP bar is the damage red, and the reshuffle note, reached by ending turns, keeps a gap from the cards.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { saveShot } from './support/shots.ts'

/** The error word's check, which the iPhone project runs, since Safari measures its own fonts. */
const ERROR_WORD_TEST = 'the UnboundLocalError line fits at 360 px'

/** The phone layout's test, which the iPhone project runs too, since an iPhone is where the cards were lost. */
const CARDS_UNDER_NOTE_TEST = 'on a phone the cards sit under the note, and the picture is back while a turn plays'

/** The largest text's phone layout, which the iPhone project runs for the same reason. */
const LARGEST_TEXT_TEST = 'at the largest text a phone shows a card on the first screen, with a note open and put away'

/** The tests in this file the iPhone project runs. */
const IPHONE_TESTS = [ERROR_WORD_TEST, CARDS_UNDER_NOTE_TEST, LARGEST_TEXT_TEST]

/** The phone projects, one in Chrome and one in Safari's WebKit, which measure the error word. */
const PHONE_PROJECTS = ['phone', 'webkit-phone']

// Leaves every test but the ones named above to the Chrome projects.
test.beforeEach(async ({ browserName }, testInfo) => {
  test.skip(browserName === 'webkit' && !IPHONE_TESTS.includes(testInfo.title), 'The iPhone project only measures the error word and the phone layouts in this file.')
})

// Checks the fight fits the screen, draws the arena, shows at most one accent and passes an axe check.
test('the moth fight fits the screen and passes an axe check', async ({ page }) => {
  await page.goto('/tests/e2e/fight.html')
  await expect(page.getByRole('heading', { level: 1, name: 'Infinite Loop Moth' })).toBeVisible()
  await expect(page.locator('.arena canvas')).toHaveCount(1)
  await expect(page.getByRole('group', { name: 'Your hand' }).getByRole('button').first()).toBeVisible()
  expect(await page.locator('[data-variant="accent"]').count()).toBeLessThanOrEqual(1)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'fight')
})

/** Short screens that real players have: a phone with the browser's bars showing, a small phone, and two laptop windows. */
const SHORT_SCREENS = [
  { width: 390, height: 664 },
  { width: 375, height: 635 },
  { width: 1280, height: 720 },
  { width: 1366, height: 650 },
]

// Checks the hand can be seen and End turn pressed with no scrolling, on each device and on short screens.
test('a card and End turn are on screen without scrolling', async ({ page }) => {
  const device = page.viewportSize()!
  for (const size of [device, ...SHORT_SCREENS]) {
    await page.setViewportSize(size)
    await page.goto('/tests/e2e/fight.html')
    await expect(page.locator('.arena canvas')).toHaveCount(1)
    const name = `${size.width} by ${size.height}`
    const endTurn = page.getByRole('button', { name: 'End turn' })
    await expect(endTurn, `End turn under the note at ${name}`).toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: 'Got it' }).click()
    await expect(endTurn, `End turn at ${name}`).toBeInViewport({ ratio: 1 })
    // Measures how much of the first card shows above the bottom of the screen, and above End turn's bar when the bar is pinned over the hand.
    const shows = await page.evaluate(() => {
      const card = document.querySelector('.hand .card')!.getBoundingClientRect()
      const end = document.querySelector('.end-bar')!.getBoundingClientRect()
      const floor = end.left < card.right ? Math.min(innerHeight, end.top) : innerHeight
      return floor - card.top
    })
    expect(shows, `the first card's visible height at ${name}`).toBeGreaterThanOrEqual(110)
  }
})

// Checks the Linter's two-move header still leaves a card and End turn on screen with no scrolling, on each device and on short screens.
test('with the Linter, a card and End turn are on screen without scrolling', async ({ page }) => {
  const device = page.viewportSize()!
  for (const size of [device, ...SHORT_SCREENS]) {
    await page.setViewportSize(size)
    await page.goto('/?seed=e2e-screens&room=start&perks=linter')
    await expect(page.locator('.arena canvas')).toHaveCount(1)
    await expect(page.locator('.bug-header .intent')).toHaveCount(2)
    const name = `${size.width} by ${size.height}`
    await expect(page.getByRole('button', { name: 'End turn' }), `End turn at ${name}`).toBeInViewport({ ratio: 1 })
    // Measures how much of the first card shows above the bottom of the screen, and above End turn's bar when the bar is pinned over the hand.
    const shows = await page.evaluate(() => {
      const card = document.querySelector('.hand .card')!.getBoundingClientRect()
      const end = document.querySelector('.end-bar')!.getBoundingClientRect()
      const floor = end.left < card.right ? Math.min(innerHeight, end.top) : innerHeight
      return floor - card.top
    })
    expect(shows, `the first card's visible height with the Linter at ${name}`).toBeGreaterThanOrEqual(110)
  }
  await saveShot(page, 'fight-linter')
})

// Checks End turn can be pressed with no scrolling while each of the tutorial's fight notes is open, since some run longer than others.
test('End turn is on screen under every tutorial fight note', async ({ page }) => {
  const device = page.viewportSize()!
  for (const size of [device, ...SHORT_SCREENS]) {
    await page.setViewportSize(size)
    const name = `${size.width} by ${size.height}`
    const endTurn = page.getByRole('button', { name: 'End turn' })
    for (const room of ['tut-moth', 'tut-beetle']) {
      await page.goto(`/?tutorial&room=${room}`)
      await expect(page.locator(`[data-note="${room}"]`)).toBeVisible()
      await expect(endTurn, `End turn under the ${room} note at ${name}`).toBeInViewport({ ratio: 1 })
    }
    await page.goto('/?tutorial&room=tut-moth')
    await expect(page.locator('[data-note="tut-moth"]')).toBeVisible()
    await expect(page.locator('.hand .card[data-playable="true"]').first()).toBeVisible()
    await page.keyboard.press('1')
    await expect(page.locator('[data-note="tut-moth-intent"]')).toBeVisible()
    await expect(endTurn, `End turn under the second moth note at ${name}`).toBeInViewport({ ratio: 1 })
  }
})

// Checks code on the cards is drawn character by character, so a beginner sees what they would type.
test('card code does not join symbols', async ({ page }) => {
  await page.goto('/tests/e2e/fight.html')
  const code = page.locator('.card-code').first()
  await expect(code).toBeVisible()
  expect(await code.evaluate((el) => getComputedStyle(el).fontVariantLigatures)).toBe('none')
})

// Checks the program panel keeps the spaces before a line, which are Python's indentation, where a browser would fold them away in normal text.
test("the program panel keeps Python's indentation", async ({ page }) => {
  await page.goto('/tests/e2e/fight.html')
  await expect(page.locator('.arena canvas')).toHaveCount(1)
  await page.locator('.card[data-playable="true"]').first().click()
  const line = page.getByRole('region', { name: "This turn's program" }).locator('li code').first()
  expect(await line.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('pre-wrap')
})

// Checks a hand card's code never wraps inside one of its pieces, so a string or a comparison is never split over two lines, and never runs past its card, at 360 px plain and at text size 1.5.
test('hand card code wraps only between whole pieces', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  for (const look of ['', '?scale=1.5']) {
    await page.goto(`/tests/e2e/fight.html${look}`)
    await expect(page.locator('.hand .card').first()).toBeVisible()
    const broken = await page.locator('.hand .card').evaluateAll((cards) =>
      cards.flatMap((card) => {
        const found: string[] = []
        for (const chunk of card.querySelectorAll('.code-chunk')) {
          if (chunk.getClientRects().length > 1) found.push(`${chunk.textContent} breaks over two lines`)
        }
        const code = card.querySelector('.card-code')!
        if (code.getBoundingClientRect().right > card.getBoundingClientRect().right + 1) found.push(`${code.textContent} runs past its card`)
        return found
      }),
    )
    expect(broken, look || 'plain').toEqual([])
  }
})

/** Sizes where the first card once sat under the fold: a 500 px phone with the senior dev's note open, and the same phone at text size 1.5 with the note put away. */
const FOLD_CASES = [
  { width: 500, height: 900, look: '', note: true },
  { width: 500, height: 900, look: '?scale=1.5', note: false },
] as const

// Checks the first card shows on the first screen, above End turn's pinned bar, with the senior dev's note open and at text size 1.5, and that a tablet keeps End turn on screen with the note open and its hand on two rows.
test('a card shows on the first screen with a note open and at text size 1.5', async ({ page }) => {
  for (const c of FOLD_CASES) {
    const name = `${c.width} by ${c.height}${c.look === '' ? '' : ' at text size 1.5'}${c.note ? ' with the note open' : ''}`
    await page.setViewportSize({ width: c.width, height: c.height })
    await page.goto(`/tests/e2e/fight.html${c.look}`)
    await expect(page.locator('.arena canvas')).toHaveCount(1)
    await expect(page.locator('[data-note="tut-moth"]')).toBeVisible()
    if (!c.note) await page.getByRole('button', { name: 'Got it' }).click()
    // Measures how much of the first card shows above the bottom of the screen, and above End turn's bar when the bar is pinned over the hand.
    const shows = await page.evaluate(() => {
      const card = document.querySelector('.hand .card')!.getBoundingClientRect()
      const end = document.querySelector('.end-bar')!.getBoundingClientRect()
      const floor = end.left < card.right ? Math.min(innerHeight, end.top) : innerHeight
      return floor - card.top
    })
    expect(shows, `the first card's visible height at ${name}`).toBeGreaterThanOrEqual(44)
  }
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto('/tests/e2e/fight.html')
  await expect(page.locator('[data-note="tut-moth"]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'End turn' }), 'End turn at 768 by 1024 with the note open').toBeInViewport({ ratio: 1 })
})

/** Phone screens as a browser leaves them, where the cards once sat under the fold for as long as a senior dev note was open. */
const NOTE_PHONES = [
  { width: 360, height: 640 },
  { width: 360, height: 720 },
  { width: 393, height: 659 },
  { width: 412, height: 780 },
]

// Checks that on a phone the cards show right under the senior dev's note, for the first note and the longer second one, that the picture comes back above them while a turn plays, and that putting the note away brings back the usual order.
test(CARDS_UNDER_NOTE_TEST, async ({ page }) => {
  // Gives how much of the first card shows above End turn's bar with the page at its top, and whether the cards or the picture come first.
  const look = () =>
    page.evaluate(() => {
      const card = document.querySelector('.hand .card')?.getBoundingClientRect()
      const hand = document.querySelector('.fight-hand')!.getBoundingClientRect()
      const picture = document.querySelector('.arena')!.getBoundingClientRect()
      const floor = Math.min(innerHeight, document.querySelector('.end-bar')!.getBoundingClientRect().top)
      return { shows: card === undefined ? 0 : floor - (card.top + scrollY), first: hand.top < picture.top ? 'cards' : 'picture' }
    })
  for (const size of NOTE_PHONES) {
    const name = `${size.width} by ${size.height}`
    await page.setViewportSize(size)
    await page.goto('/tests/e2e/fight.html')
    await expect(page.locator('.arena canvas')).toHaveCount(1)
    await expect(page.locator('[data-note="tut-moth"]')).toBeVisible()
    expect((await look()).shows, `the first card under the first note at ${name}`).toBeGreaterThanOrEqual(44)
    await page.locator('.hand .card').first().click()
    await expect(page.locator('[data-note="tut-moth-intent"]')).toBeVisible()
    expect((await look()).shows, `the first card under the second note at ${name}`).toBeGreaterThanOrEqual(44)
  }
  expect((await look()).first).toBe('cards')
  await page.getByRole('button', { name: 'End turn' }).click()
  await expect.poll(async () => (await look()).first, { message: 'the picture while the turn plays', intervals: [50] }).toBe('picture')
  await expect.poll(async () => (await look()).first, { message: 'the cards once the turn is over', timeout: 15_000 }).toBe('cards')
  await page.getByRole('button', { name: 'Got it' }).click()
  await expect.poll(async () => (await look()).first, 'the usual order once the note is away').toBe('picture')
})

/** Phones at the largest text, where every card once sat under End turn's bar, with the first fight's note open and put away. */
const LARGEST_TEXT_PHONES = [
  { width: 360, height: 640 },
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 412, height: 780 },
]

// Checks that at the largest text a phone shows most of a card above End turn's bar under both of the first fight's notes and with the note put away, and that the picture is still first while a turn plays.
test(LARGEST_TEXT_TEST, async ({ page }) => {
  // Gives how much of the first card shows above End turn's bar with the page at its top, and whether the cards or the picture come first.
  const look = () =>
    page.evaluate(() => {
      const card = document.querySelector('.hand .card')?.getBoundingClientRect()
      const hand = document.querySelector('.fight-hand')!.getBoundingClientRect()
      const picture = document.querySelector('.arena')!.getBoundingClientRect()
      const floor = Math.min(innerHeight, document.querySelector('.end-bar')!.getBoundingClientRect().top)
      return { shows: card === undefined ? 0 : floor - (card.top + scrollY), first: hand.top < picture.top ? 'cards' : 'picture' }
    })
  for (const size of LARGEST_TEXT_PHONES) {
    const name = `${size.width} by ${size.height}`
    await page.setViewportSize(size)
    await page.goto('/tests/e2e/fight.html?scale=1.5')
    await expect(page.locator('.arena canvas')).toHaveCount(1)
    await expect(page.locator('[data-note="tut-moth"]')).toBeVisible()
    expect((await look()).shows, `the first card with the first note open at ${name}`).toBeGreaterThanOrEqual(110)
    await page.locator('.hand .card').first().click()
    await expect(page.locator('[data-note="tut-moth-intent"]')).toBeVisible()
    expect((await look()).shows, `the first card with the second note open at ${name}`).toBeGreaterThanOrEqual(110)
    await page.getByRole('button', { name: 'Got it' }).click()
    await expect(page.locator('.dev-note')).toHaveCount(0)
    expect((await look()).shows, `the first card with the note put away at ${name}`).toBeGreaterThanOrEqual(110)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `sideways scroll at ${name}`).toBeLessThanOrEqual(0)
  }
  await page.getByRole('button', { name: 'End turn' }).click()
  await expect.poll(async () => (await look()).first, { message: 'the picture while the turn plays', intervals: [50] }).toBe('picture')
  await expect.poll(async () => (await look()).first, { message: 'the cards once the turn is over', timeout: 15_000 }).toBe('cards')
})

// Checks a phone's sideways hand leaves room for a lifted card's top edge and for the focus outline around it, which the scrolling row once cut off.
test('a lifted card and its focus outline fit inside a phone hand', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/tests/e2e/fight.html')
  const card = page.locator('.hand .card').first()
  await expect(card).toBeVisible()
  await card.focus()
  await card.hover()
  // Gives the room left between the outline's outer edge and the edge the hand clips at, at the top and at the left.
  const room = () =>
    page.evaluate(() => {
      const hand = document.querySelector('.hand')!.getBoundingClientRect()
      const first = document.querySelector<HTMLElement>('.hand .card')!
      const look = getComputedStyle(first)
      const outline = look.outlineStyle === 'none' ? 0 : parseFloat(look.outlineWidth) + parseFloat(look.outlineOffset)
      const box = first.getBoundingClientRect()
      return { outline, lifted: new DOMMatrix(look.transform).m42, top: box.top - outline - hand.top, left: box.left - outline - hand.left }
    })
  await expect.poll(async () => (await room()).lifted, 'the card lifts').toBe(-3)
  const seen = await room()
  expect(seen.outline, 'the focus outline').toBeGreaterThan(0)
  expect(seen.top, 'room above the outline').toBeGreaterThanOrEqual(0)
  expect(seen.left, 'room left of the outline').toBeGreaterThanOrEqual(0)
})

// Checks the player's HP bar is ink, so the damage red means the bug's HP alone.
test("only the bug's HP bar is red", async ({ page }) => {
  await page.goto('/tests/e2e/fight.html')
  await expect(page.locator('.you .hp-fill')).toHaveCount(1)
  const [bug, you, damage, ink] = await page.evaluate(() => {
    // Gives a palette variable's color as the browser writes it.
    const color = (name: string) => {
      const probe = document.createElement('span')
      probe.style.color = `var(${name})`
      document.body.append(probe)
      const seen = getComputedStyle(probe).color
      probe.remove()
      return seen
    }
    const fill = (selector: string) => getComputedStyle(document.querySelector(selector)!).backgroundColor
    return [fill('.bug-header .hp-fill'), fill('.you .hp-fill'), color('--damage'), color('--ink')]
  })
  expect(bug).toBe(damage)
  expect(you).toBe(ink)
})

// Ends turns until the draw pile runs out and the reshuffle note shows, then checks it keeps clear of the cards under it on a laptop and a phone.
test('the reshuffle note keeps a gap from the cards', async ({ page }) => {
  await page.goto('/?seed=e2e-screens&room=start')
  await expect(page.locator('.arena canvas')).toHaveCount(1)
  const note = page.locator('.fight-hand .note')
  for (let turn = 1; (await note.count()) === 0; turn++) {
    expect(turn, 'turns before the draw pile runs out').toBeLessThan(6)
    await page.getByRole('button', { name: 'End turn' }).click()
    await expect(page.getByText(`Turn ${turn + 1}`, { exact: true })).toBeVisible({ timeout: 8000 })
    await page.waitForTimeout(500)
  }
  for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size)
    const gap = await note.evaluate((el) => document.querySelector('.hand .card')!.getBoundingClientRect().top - el.getBoundingClientRect().bottom)
    expect(gap, `at ${size.width} px`).toBeGreaterThanOrEqual(10)
  }
})

// Checks a laptop at text size 1.5 keeps the arena it had before the screen audit, with the senior dev's note open and put away: the caps grow with the text size once, so a 1280 by 800 window still shows about 220 px of arena with the note put away, not its floor.
test('a laptop arena at text size 1.5 keeps its height', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/tests/e2e/fight.html?scale=1.5')
  await expect(page.locator('.arena canvas')).toHaveCount(1)
  await expect(page.locator('[data-note="tut-moth"]')).toBeVisible()
  for (const note of [true, false]) {
    if (!note) await page.getByRole('button', { name: 'Got it' }).click()
    // Measures the arena and works out the height the caps from before the audit gave it: the larger of the floor and the window less the room the rest of the fight needs, both in rem, and no taller than its 16 by 9 shape allows.
    const { height, old } = await page.evaluate((open) => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
      const [floor, room] = open ? [5.5, 30.5] : [6, 21.5]
      const box = document.querySelector('.arena')!.getBoundingClientRect()
      return { height: box.height, old: Math.min((box.width * 9) / 16, Math.max(floor * rem, innerHeight - room * rem)) }
    }, note)
    if (!note) expect(old, 'the height the old caps gave with the note put away').toBeGreaterThan(200)
    expect(height, `the arena at 1280 by 800, text size 1.5${note ? ', note open' : ''}`).toBeGreaterThanOrEqual(old - 1)
  }
})

// Plays a card, ends the turn, and checks the turn plays out and the next turn starts.
test('playing a card and ending the turn plays the turn out', async ({ page }) => {
  await page.goto('/tests/e2e/fight.html')
  await expect(page.locator('.arena canvas')).toHaveCount(1)
  await page.locator('.card[data-playable="true"]').first().click()
  await expect(page.getByRole('region', { name: "This turn's program" }).locator('li')).toHaveCount(1)
  await page.getByRole('button', { name: 'End turn' }).click()
  await expect(page.locator('.program-lines li[aria-current="step"]')).toHaveCount(1)
  await saveShot(page, 'fight-playback')
  await expect(page.getByText('Turn 2')).toBeVisible({ timeout: 8000 })
  await expect(page.locator('.card[data-playable="true"]').first()).toBeFocused()
})

// Checks the after hours theme keeps the fight free of axe problems, contrast included.
test('the fight in the after hours theme passes an axe check', async ({ page }) => {
  await page.goto('/tests/e2e/fight.html?theme=afterHours')
  await expect(page.getByRole('heading', { level: 1, name: 'Infinite Loop Moth' })).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(30, 29, 27)')
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'fight-after-hours')
})

/** The fights the error word is measured in: plain and with the Linter's taller header, at text size 1 and 1.5. */
const ERROR_WORD_LOOKS = ['', 'scale=1.5', 'linter', 'linter&scale=1.5']

// Checks the UnboundLocalError word floats wholly inside the arena's canvas, which would clip it, and inside the page, with no sideways scroll, on a 360 by 640 phone.
test(ERROR_WORD_TEST, async ({ page }) => {
  test.skip(!PHONE_PROJECTS.includes(test.info().project.name), 'The phone in Chrome and the iPhone in WebKit cover both engines a phone uses.')
  await page.setViewportSize({ width: 360, height: 640 })
  for (const look of ERROR_WORD_LOOKS) {
    const name = `at 360 by 640${look === '' ? '' : ` with ${look}`}`
    await page.goto(`/tests/e2e/fight.html?${look}`)
    const canvas = page.locator('.arena canvas')
    await expect(canvas).toHaveCount(1)
    await page.evaluate(() => document.fonts.load('34px "Patrick Hand"').then(() => undefined))
    await page.waitForFunction(() => window.fightArenas.length > 0)
    await page.evaluate(() => {
      for (const arena of window.fightArenas) arena.send({ kind: 'step', step: { kind: 'nameError', line: null, local: true, ms: 200, say: '' } })
    })
    await expect(canvas, `the error word's box ${name}`).toHaveAttribute('data-float', /UnboundLocalError/)
    // Turns the box the arena wrote, in game pixels, into page pixels by the canvas's place and size on the page.
    const seen = await canvas.evaluate((el: HTMLCanvasElement) => {
      const box = JSON.parse(el.dataset.float!) as { x: number; y: number; width: number; height: number }
      const rect = el.getBoundingClientRect()
      const across = rect.width / el.width
      const down = rect.height / el.height
      return {
        canvas: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
        word: { left: rect.left + box.x * across, right: rect.left + (box.x + box.width) * across, top: rect.top + box.y * down, bottom: rect.top + (box.y + box.height) * down },
        width: innerWidth,
        scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }
    })
    expect(seen.word.left, `the error word's left edge inside the arena ${name}`).toBeGreaterThanOrEqual(seen.canvas.left)
    expect(seen.word.right, `the error word's right edge inside the arena ${name}`).toBeLessThanOrEqual(seen.canvas.right)
    expect(seen.word.top, `the error word's top inside the arena ${name}`).toBeGreaterThanOrEqual(seen.canvas.top)
    expect(seen.word.bottom, `the error word's bottom inside the arena ${name}`).toBeLessThanOrEqual(seen.canvas.bottom)
    expect(seen.word.left, `the error word on the page ${name}`).toBeGreaterThanOrEqual(0)
    expect(seen.word.right, `the error word on the page ${name}`).toBeLessThanOrEqual(seen.width)
    expect(seen.scroll, `no sideways scroll ${name}`).toBeLessThanOrEqual(0)
  }
})
