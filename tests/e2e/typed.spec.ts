/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 2.7
 * Intent: Checks the typed round screen in a real browser: real Pyodide boots under the site's Content Security Policy, a wrong answer shows its error and costs HP, the right answer passes every test, and Continue leaves the room.
 * Decision: Runs on the desktop project only, since booting Pyodide three times would triple the slowest check; the screen's tablet and phone layout is covered by the axe and overflow checks here plus the jsdom tests of the code keys. Code is put in with insertText so CodeMirror's auto indent cannot change what the test types. Text checks match whole elements exactly, since the screen reader's live region repeats the same words inside a longer sentence. Version 1.6 (stage 5, Task 10): a real failed run in Pyodide asks the Rubber Duck in Chrome, Safari's WebKit and Firefox, in the paper, after hours and high contrast looks: Ask the duck is plain beside its count, the note quotes the line that failed with its number and names the known mistake, axe passes, and at 360 px with text size 1.5 nothing scrolls sideways or clips. The note loads lazily, so every check waits for it explicitly. Version 1.7 (stage 5, Task 11): on a touch phone (the iPhone project runs this file) a stand-in on-screen keyboard opens over the first senior dev note and Run code must rise with the code keys; the check waits for the loaded screen's own heading, since the stand-in for a lazy screen has another, and skips on projects without touch. Version 1.8 (stage 5, Task 10 fix round 3): the gift note is named "Senior dev's note about your rubber duck", which never contains the lesson note's name, and is found by that exact name. The keyboard check makes sure the stand-in keyboard went in right after the page opens, so a refused stand-in fails at once with a clear message. Version 1.9 (stage 5): a second duck check spends the only duck, fails again and reads the drawn style of the off Ask the duck (dashed, soft ink, no hover fill; full ink in high contrast), since jsdom only sees the class; its screenshots show the off button beside its reason. Version 2.0 (stage 6, Task 5): a seeded Beginner run on a fresh browser stands in the Hydra's first head, its first tier 4 round, and meets the senior dev's walkthrough: Basics first, since this browser never played the first day, leading on to Lists, which is stepped through and put away with focus back on Walk me through it, and then the round's code runs in real Pyodide. The panel passes axe and the page keeps the site's Content Security Policy. Version 2.1 (stage 6, Task 11): the gift note now waits for the first failed run and shows beside Ask the duck, so the Duck check finds the lesson note first and the gift note after the run; and on a 360 by 640 phone, plain and at text size 1.5, a failed run's error comes into view with no scroll by the player. Version 2.2 (stage 6, Task 11): a first-day typed room is now headed Type some Python, and the count reads Tests to pass. Version 2.3 (stage 6, Task 11 fix round 1): code set inside a hint or a note is checked at 360 px and text size 1.5, on the Beginner Hydra head's syntax hint and the first day's third typed room note, for any box it would run past or widen. Version 2.4 (stage 6, Task 11 fix round 3): that check now opens the hint it reads (the Hydra's syntax hint and, new, the Beginner Ghost's full hint, whose with open(path) as f: fills a line with a comma after it), and measures each piece against the content box of the paragraph, list item or section it sits in, not its own parent, which can be a span as wide as the piece; that block must not scroll sideways either, so punctuation pushed past the line's edge fails too. Version 2.5 (stage 6, Task 11 fix round 4): the inline code check waits for each piece inside the box it measures (the Hydra's Syntax hint region, which Beginner shows with no button to press, the senior dev's note, and the Ghost's Full hint region once Full hint (free on Beginner) is pressed), so no case presses a button that is not there or measures the same code in another hint. Version 2.6 (stage 6): a laptop check at 1366 by 650, about what a small laptop leaves a browser page: a miss, the Duck's note and a pass each come into view whole, with the button the player needs next, and no scroll by the player. The printed output check waits for the round to settle before it measures the row, which moves as the gift note drops in above it, and checks that the row then shows on a laptop. Each walkthrough step is checked the same way on a laptop and a small phone: Next brings the whole step into view with its buttons, and nothing sits over them, which is asked of the page itself since the run row and the code keys stick over the foot of a touch screen. Version 2.7 (stage 7): the editor's underlines, Run code's off look and the error note's strip are measured in the browser.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { expectRunCodeRisesWithKeyboard, expectStandInKeyboard, fakeKeyboard } from './support/keyboard.ts'
import { BOOT_WAIT, selectAllCode } from './support/play.ts'
import { saveShot } from './support/shots.ts'
import { openWalkthroughLastStep, walkthroughPanel } from './support/walkthrough.ts'

// Replaces everything in the CodeMirror editor with the given code.
async function typeCode(page: Page, code: string): Promise<void> {
  await page.locator('.cm-content').click()
  await selectAllCode(page)
  await page.keyboard.insertText(code)
}

// Holds the code editor back, so the plain text box stays on the page until the returned function lets the editor in.
async function holdEditor(page: Page): Promise<() => void> {
  let letIn = () => {}
  const held = new Promise<void>((resolve) => {
    letIn = resolve
  })
  await page.route('**/CodeMirrorEditor-*.js', async (route) => {
    await held
    await route.continue()
  })
  return letIn
}

// Collects console messages that mention the Content Security Policy.
function cspMessages(page: Page): string[] {
  const found: string[] = []
  page.on('console', (msg) => {
    if (msg.text().includes('Content Security Policy')) found.push(msg.text())
  })
  return found
}

// Checks the note screen fits, passes axe, and shows the starter code in the real editor.
test('the senior dev note fits the screen and passes an axe check', async ({ page }) => {
  await page.goto('/tests/e2e/typed.html')
  await expect(page.getByRole('heading', { level: 1, name: 'Type some Python' })).toBeVisible()
  await expect(page.locator('.cm-content')).toContainText('def add_bonus(text):')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  expect(await page.locator('[data-variant="accent"]').count()).toBeLessThanOrEqual(1)
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'typed')
})

// Checks the editor draws <= and == as the two characters the player typed, not one joined symbol.
test('the editor does not join symbols', async ({ page }) => {
  await page.goto('/tests/e2e/typed.html')
  const line = page.locator('.cm-line').first()
  await expect(line).toBeVisible()
  expect(await line.evaluate((el) => getComputedStyle(el).fontVariantLigatures)).toBe('none')
})

// Checks the editor underlines nothing in ordinary code, since an underline reads as a mistake in every other editor.
test('the editor underlines no names', async ({ page }) => {
  await page.goto('/tests/e2e/typed.html')
  await expect(page.locator('.cm-content')).toBeVisible()
  await typeCode(page, 'def add_bonus(text):\n    return int(text) + 3')
  await expect(page.locator('.cm-line')).toHaveCount(2)
  const underlined = await page.locator('.cm-line span').evaluateAll((spans) => spans.filter((span) => getComputedStyle(span).textDecorationLine !== 'none').map((span) => span.textContent))
  expect(underlined).toEqual([])
})

// Checks Run code looks off while the code runs: dashed in the soft ink with no fill, and in high contrast in the full ink; the page's Python is held back so the run stays on its way, and the test doesn't wait for the page's load event, which Firefox holds until those files come.
test('Run code looks off while the code runs', async ({ page }) => {
  await page.route('**/pyodide/**', () => undefined)
  for (const [look, ink] of [['', '--ink-soft'], ['?contrast=high', '--ink']] as const) {
    await page.goto(`/tests/e2e/typed.html${look}`, { waitUntil: 'domcontentloaded' })
    const run = page.getByRole('button', { name: 'Run code' })
    await run.click()
    await expect(run).toHaveAttribute('aria-disabled', 'true')
    // Reads how the button is drawn beside the color it should wear.
    const drawn = () =>
      run.evaluate((el, inkVar) => {
        const probe = document.createElement('span')
        probe.style.color = `var(${inkVar})`
        document.body.append(probe)
        const want = getComputedStyle(probe).color
        probe.remove()
        const style = getComputedStyle(el)
        return { edge: style.borderTopStyle, border: style.borderTopColor === want, words: style.color === want, fill: style.backgroundColor }
      }, ink)
    await expect.poll(drawn, look || 'paper').toEqual({ edge: 'dashed', border: true, words: true, fill: 'rgba(0, 0, 0, 0)' })
  }
  await page.unrouteAll({ behavior: 'ignoreErrors' })
})

// Checks no key is lost when the code editor loads while the player is typing in the middle of the code.
test('typing carries on when the code editor loads', async ({ page }) => {
  const letIn = await holdEditor(page)
  await page.goto('/?tutorial&room=tut-t1', { waitUntil: 'domcontentloaded' })
  const box = page.locator('.plain-editor')
  await box.click()
  await page.keyboard.press('ControlOrMeta+Home')
  await page.keyboard.type('abcdefghijklm')
  await expect(box).toBeFocused()
  letIn()
  await page.keyboard.type('nopqrstuvwxyz', { delay: 40 })
  await expect(page.locator('.cm-content')).toBeFocused()
  await page.keyboard.type('123')
  await expect(page.locator('.cm-line').first()).toHaveText('abcdefghijklmnopqrstuvwxyz123def add_bonus(text):')
})

// Checks a key that lands the moment the code editor appears, before React has finished setting it up, is kept where it was typed.
test('a key pressed as the code editor appears is kept', async ({ page }) => {
  await page.addInitScript(() => {
    const watch = new MutationObserver(() => {
      if (document.activeElement?.className.includes('cm-content') !== true) return
      watch.disconnect()
      document.execCommand('insertText', false, 'X')
    })
    watch.observe(document, { childList: true, subtree: true })
  })
  const letIn = await holdEditor(page)
  await page.goto('/?tutorial&room=tut-t1', { waitUntil: 'domcontentloaded' })
  await page.locator('.plain-editor').click()
  await page.keyboard.press('ControlOrMeta+Home')
  letIn()
  await expect(page.locator('.cm-content')).toBeFocused()
  await page.keyboard.type('Y')
  await expect(page.locator('.cm-line').first()).toHaveText('XYdef add_bonus(text):')
})

// Checks selected code is still selected after the code editor loads, from the same end, so the next key does what the player expects.
test('a selection stays when the code editor loads', async ({ page }) => {
  const letIn = await holdEditor(page)
  await page.goto('/?tutorial&room=tut-t1', { waitUntil: 'domcontentloaded' })
  await page.locator('.plain-editor').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('ControlOrMeta+Shift+Home')
  letIn()
  await expect(page.locator('.cm-content')).toBeVisible()
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.insertText('X')
  await expect(page.locator('.cm-content')).toHaveText('dX')
})

// Checks the code editor leaves focus alone when the player is on something else as it loads.
test('the code editor does not take focus from a button', async ({ page }) => {
  const letIn = await holdEditor(page)
  await page.goto('/?tutorial&room=tut-t1', { waitUntil: 'domcontentloaded' })
  const run = page.getByRole('button', { name: 'Run code' })
  await run.focus()
  letIn()
  await expect(page.locator('.cm-content')).toBeVisible()
  await expect(run).toBeFocused()
})

// Runs a wrong answer, then the right one, through real Pyodide, and leaves the room.
test('a wrong answer costs HP and the right answer passes every test', async ({ page }) => {
  test.setTimeout(120_000)
  const csp = cspMessages(page)
  await page.goto('/tests/e2e/typed.html')
  await expect(page.getByText('HP 40 of 40', { exact: true })).toBeVisible()

  await typeCode(page, 'def add_bonus(text):\n    return text + 3')
  await page.getByRole('button', { name: 'Run code' }).click()
  await expect(page.getByText('TypeError on line 2', { exact: true })).toBeVisible(BOOT_WAIT)
  await expect(page.getByText('HP 37 of 40', { exact: true })).toBeVisible(BOOT_WAIT)
  // The error's strip is the damage red, so it never looks like a tip.
  const strip = await page.locator('.results .note').first().evaluate((el) => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--damage)'
    document.body.append(probe)
    const damage = getComputedStyle(probe).color
    probe.remove()
    return getComputedStyle(el).borderLeftColor === damage
  })
  expect(strip, 'the error note wears the damage strip').toBe(true)
  await saveShot(page, 'typed-error')

  await typeCode(page, 'def add_bonus(text):\n    return int(text) + 3')
  await page.getByRole('button', { name: 'Run code' }).click()
  const tests = page.getByRole('list', { name: 'Tests' })
  await expect(tests.getByText('Passed', { exact: true })).toHaveCount(3, BOOT_WAIT)
  await expect(page.getByText('HP 37 of 40', { exact: true })).toBeVisible()
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'typed-passed')

  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'The floor map' })).toBeVisible()
  expect(csp).toEqual([])
})

// Checks that on a small phone, where a run's results land under the first screen, a failed run brings its error into view, with no scroll by the player, plain and at text size 1.5.
test("a failed run's error comes into view on a small phone", async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 360, height: 640 })
  for (const look of ['', '?scale=1.5']) {
    await page.goto(`/tests/e2e/typed.html${look}`)
    await expect(page.locator('.cm-editor')).toBeVisible()
    await typeCode(page, 'def add_bonus(text):\n    return text + 3')
    await page.getByRole('button', { name: 'Run code' }).click()
    const error = page.getByText('TypeError on line 2', { exact: true })
    await expect(error).toBeVisible(BOOT_WAIT)
    await expect(error, look || 'plain').toBeInViewport()
  }
  await saveShot(page, 'typed-error-in-view-large-text')
})

/** The Beginner Hydra round, whose walkthrough opens by itself. */
const HYDRA_ROUND = '/tests/e2e/between.html?screen=typed&bug=spaghettiHydra&difficulty=beginner&proved=1,2,3'

/** The Beginner Ghost round with one duck to spend and every tier taught, so no walkthrough opens. */
const GHOST_ROUND = '/tests/e2e/between.html?screen=typed&bug=danglingFileGhost&difficulty=beginner&proved=1,2,3,4,5,6,7&ducks=1'
/** How much of a thing must show to count as whole: all of it, less a rounded edge. */
const WHOLE = { ratio: 0.99 }

// Checks that on a laptop window, where the list starts in view but ends under the screen, the player never has to scroll: a miss shows every test with Run code and Ask the duck, asking shows the whole note, and a pass shows every test with Continue.
test('a miss, the duck note and a pass each come into view whole on a laptop', async ({ page }) => {
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 1366, height: 650 })
  await page.goto(GHOST_ROUND)
  await expect(page.locator('.cm-editor')).toBeVisible()
  await typeCode(page, 'def count_lines(path):\n    with open(path) as f:\n        return f.read().count("\\n")')
  const run = page.getByRole('button', { name: 'Run code' })
  const tests = page.getByRole('list', { name: 'Tests' })
  await run.click()
  const ask = page.getByRole('button', { name: 'Ask the duck' })
  await expect(ask).toBeVisible(BOOT_WAIT)
  await expect(tests).toBeInViewport(WHOLE)
  await expect(ask).toBeInViewport(WHOLE)
  await expect(run).toBeInViewport(WHOLE)
  await saveShot(page, 'typed-miss-in-view-laptop')

  await ask.click()
  const note = page.getByRole('complementary', { name: "The duck's note" })
  await expect(note.getByRole('heading', { name: "The duck's note" })).toBeFocused({ timeout: 20_000 })
  await expect(note).toBeInViewport(WHOLE)

  await typeCode(page, 'def count_lines(path):\n    with open(path) as f:\n        return len(f.readlines())')
  await run.click()
  const go = page.getByRole('button', { name: 'Continue' })
  await expect(go).toBeVisible(BOOT_WAIT)
  await expect(tests).toBeInViewport(WHOLE)
  await expect(go).toBeInViewport(WHOLE)
})

// Checks that every step of the walkthrough shows whole with its buttons once Next is pressed, clear of the code keys and Run code on a touch screen, with no scroll by the player after the first step. On a small touch screen the last step is taller than the space left, so there its first line has to stay in view instead.
test('each walkthrough step shows with its buttons, on a laptop and a small phone', async ({ page }) => {
  for (const size of [{ width: 1366, height: 650 }, { width: 360, height: 640 }]) {
    await page.setViewportSize(size)
    await page.goto(HYDRA_ROUND)
    const panel = walkthroughPanel(page)
    await expect(page.locator('.cm-editor')).toBeVisible()
    const moves = panel.locator('.walkthrough-moves')
    const next = panel.getByRole('button', { name: 'Next', exact: true })
    await next.scrollIntoViewIfNeeded()
    for (let step = 2; (await next.count()) > 0; step++) {
      await next.press('Enter')
      await expect(panel.getByText(`Step ${step} of `)).toBeInViewport(WHOLE)
      if (size.width === 360 && (await next.count()) === 0 && (await page.locator('.code-keys').isVisible())) break
      await expect(moves).toBeInViewport(WHOLE)
      if ((await next.count()) === 0) await expect(panel.getByRole('figure', { name: 'What it prints' })).toBeInViewport(WHOLE)
      // Asks the page what is really on top at the foot of each button, since the code keys and the run row can sit over it.
      const covered = () =>
        moves.getByRole('button').evaluateAll((buttons) =>
          buttons.filter((b) => {
            const at = b.getBoundingClientRect()
            return !b.contains(document.elementFromPoint(at.x + at.width / 2, at.bottom - 3))
          }).map((b) => b.textContent),
        )
      await expect.poll(covered, `nothing covers the buttons on step ${step} at ${size.width} px`).toEqual([])
    }
    await saveShot(page, `typed-walkthrough-last-step-${size.width}`)
  }
})

// Checks printed output is listed on real lines with Expected beside Got, on a laptop and a small phone.
test('printed output shows on real lines, side by side', async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/?tutorial&room=tut-t3')
  await typeCode(page, 'for i in range(3):\n    print(i)')
  await page.getByRole('button', { name: 'Run code' }).click()
  const row = page.locator('.test-row[data-printed]')
  // The duck's gift note and Ask the duck drop in above the tests as the round settles, so the row is measured only once they are there.
  await expect(page.getByRole('button', { name: 'Ask the duck' })).toBeVisible(BOOT_WAIT)
  await expect(row, 'the missed test shows on a laptop, under the gift note').toBeInViewport(WHOLE)
  for (const size of [{ width: 1280, height: 720 }, { width: 375, height: 635 }]) {
    await page.setViewportSize(size)
    expect(await row.locator('.test-want code').innerText()).toBe('1\n2\n3')
    expect(await row.locator('.test-got code').innerText()).toBe('0\n1\n2')
    // Both places are read in one go, so a page still on the move can't come between them.
    const [want, got] = await row.evaluate((el) => ['.test-want', '.test-got'].map((part) => el.querySelector(part)!.getBoundingClientRect().toJSON() as DOMRect))
    expect(Math.abs(want.y - got.y)).toBeLessThanOrEqual(1)
    expect(got.x).toBeGreaterThan(want.x + want.width)
    const line = await row.locator('.test-want code').evaluate((el) => parseFloat(getComputedStyle(el).lineHeight))
    expect((await row.locator('.test-want code').boundingBox())!.height).toBeGreaterThanOrEqual(line * 2.9)
  }
  await saveShot(page, 'typed-printed-phone')
})

// Checks the boss's 15 dots all fit on a small phone beside an unbroken count, with no sideways scroll.
test('every check dot fits on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 635 })
  await page.goto('/?tutorial&room=boss')
  await expect(page.getByText('Tests to pass: 15')).toBeVisible()
  const dots = page.locator('.check-mark')
  await expect(dots).toHaveCount(15)
  for (const dot of await dots.all()) {
    const box = (await dot.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(375)
    expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(0.5)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})

// Checks code set inside a hint or a note never runs past its box or pushes the page sideways at 360 px and text size 1.5, where a line holds about 15 characters of code: the Beginner Hydra head's syntax hint (kept.append(head) is 17 characters with no space), the senior dev's note in the third typed room of the first day (for i in range(1, 4)) and the Beginner Ghost's full hint, opened with its Full hint (free on Beginner) button, whose with open(path) as f: fills a line with a comma straight after it. On Beginner the syntax hint is already open as a region, with no button, so the Hydra case opens nothing; each case waits for the piece inside the box it is about (the Syntax hint region, the senior dev's note, the Full hint region), since the Ghost's syntax hint, open on Beginner, shows with open(path) as f: too. Each piece is measured against the content box of the block it sits in (its paragraph, list item or section, less that block's right padding), since a piece's own parent can be a span as wide as the piece, and each such block must not scroll sideways, which also catches punctuation pushed past the edge.
test('code in a hint or a note never runs past its box at 360 px and text size 1.5', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  const rooms = [
    { path: '/tests/e2e/between.html?screen=typed&bug=spaghettiHydra&difficulty=beginner&proved=1,2,3&scale=1.5', heading: 'Spaghetti Code Hydra', open: null, box: { role: 'region', name: 'Syntax hint' }, code: 'kept.append(head)' },
    { path: '/?tutorial&room=tut-t3&scale=1.5', heading: 'Type some Python', open: null, box: { role: 'complementary', name: 'Note from the senior dev' }, code: 'for i in range(1, 4)' },
    { path: '/tests/e2e/between.html?screen=typed&bug=danglingFileGhost&difficulty=beginner&proved=1,2,3&scale=1.5', heading: 'Dangling File Ghost', open: 'Full hint (free on Beginner)', box: { role: 'region', name: 'Full hint' }, code: 'with open(path) as f:' },
  ] as const
  for (const room of rooms) {
    await page.goto(room.path)
    await expect(page.getByRole('heading', { level: 1, name: room.heading })).toBeVisible({ timeout: 20_000 })
    if (room.open !== null) await page.getByRole('button', { name: room.open, exact: true }).click()
    const box = page.getByRole(room.box.role, { name: room.box.name, exact: true })
    await expect(box.locator('.inline-code', { hasText: room.code })).toBeVisible()
    const overflows = await page.evaluate(() => {
      const boxes = [document.documentElement, ...document.querySelectorAll<HTMLElement>('.hint, .dev-note, .challenge')]
      const wide = boxes.filter((el) => el.scrollWidth > el.clientWidth).map((el) => `${el.className || 'page'}: ${el.scrollWidth} > ${el.clientWidth}`)
      for (const code of document.querySelectorAll<HTMLElement>('.inline-code')) {
        const block = code.closest<HTMLElement>('p, li, section, div')!
        const style = getComputedStyle(block)
        const right = block.getBoundingClientRect().right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight)
        if (code.getBoundingClientRect().right > right + 0.5) wide.push(`${code.textContent} runs past its line`)
        if (block.scrollWidth > block.clientWidth) wide.push(`the line holding ${code.textContent} scrolls sideways: ${block.scrollWidth} > ${block.clientWidth}`)
      }
      return wide
    })
    expect(overflows, room.path).toEqual([])
  }
  await saveShot(page, 'typed-inline-code-large-text')
})

// Checks the after hours theme keeps the note screen free of axe problems, contrast included.
test('the note in the after hours theme passes an axe check', async ({ page }) => {
  await page.goto('/tests/e2e/typed.html?theme=afterHours')
  await expect(page.getByRole('heading', { level: 1, name: 'Type some Python' })).toBeVisible()
  await expect(page.locator('.cm-content')).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(30, 29, 27)')
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'typed-after-hours')
})

// Fails a real run, asks the Rubber Duck and reads its note in every look, then at 360 px with text size 1.5.
test('the Rubber Duck explains a failed run in every look', async ({ page }) => {
  test.setTimeout(300_000)
  const csp = cspMessages(page)
  for (const [name, look] of [['paper', ''], ['after-hours', '?theme=afterHours'], ['high-contrast', '?contrast=high']] as const) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(`/tests/e2e/typed.html${look}`)
    await expect(page.getByRole('complementary', { name: 'Note from the senior dev', exact: true })).toBeVisible()
    await expect(page.getByRole('complementary', { name: "Senior dev's note about your rubber duck", exact: true })).toHaveCount(0)
    await typeCode(page, 'def add_bonus(text):\n    return text + 3')
    await page.getByRole('button', { name: 'Run code' }).click()
    await expect(page.getByText('TypeError on line 2', { exact: true })).toBeVisible(BOOT_WAIT)
    const ask = page.getByRole('button', { name: 'Ask the duck' })
    await expect(ask).toBeVisible(BOOT_WAIT)
    await expect(page.getByRole('complementary', { name: "Senior dev's note about your rubber duck", exact: true })).toBeVisible()
    await expect(ask).toHaveAttribute('data-variant', 'plain')
    await expect(ask).toHaveAccessibleDescription('1 duck left')
    await expect(page.locator('main [data-variant="accent"]')).toHaveCount(1)
    await ask.click()
    const note = page.getByRole('complementary', { name: "The duck's note" })
    await expect(note).toBeVisible({ timeout: 20_000 })
    await expect(note.getByRole('heading', { name: "The duck's note" })).toBeFocused()
    await expect(note.locator('.duck-quote figcaption')).toHaveText('Line 2')
    expect(await note.locator('.duck-quote code').textContent()).toBe('    return text + 3')
    await expect(note.locator('.duck-known')).toContainText('A common slip:')
    await expect(ask).toHaveCount(0)
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations.map((v) => `${name}: ${v.id}`)).toEqual([])
    await saveShot(page, `typed-duck-${name}`)
  }

  await page.setViewportSize({ width: 360, height: 640 })
  await page.evaluate(() => document.documentElement.style.setProperty('--text-scale', '1.5'))
  const note = page.getByRole('complementary', { name: "The duck's note" })
  await expect(note).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  const clipped = await note.locator('p, figure, pre, h3').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length)
  expect(clipped).toBe(0)
  await saveShot(page, 'typed-duck-large-text')
  expect(csp).toEqual([])
})

// Spends the only duck, fails again, and checks Ask the duck then draws as off: dashed in the soft ink with no hover fill, and in high contrast dashed in the full ink.
test('Ask the duck looks off once the ducks run out', async ({ page }) => {
  test.setTimeout(240_000)
  for (const [name, look, ink] of [['paper', '', '--ink-soft'], ['high-contrast', '?contrast=high', '--ink']] as const) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(`/tests/e2e/typed.html${look}`)
    await typeCode(page, 'def add_bonus(text):\n    return text + 3')
    await page.getByRole('button', { name: 'Run code' }).click()
    const ask = page.getByRole('button', { name: 'Ask the duck' })
    await expect(ask).toBeVisible(BOOT_WAIT)
    await ask.click()
    await expect(page.getByRole('complementary', { name: "The duck's note" })).toBeVisible({ timeout: 20_000 })
    await page.getByRole('button', { name: 'Run code' }).click()
    await expect(ask).toHaveAccessibleDescription('No ducks left today. After your first day, the shop sells more.', BOOT_WAIT)
    await expect(ask).toHaveAttribute('aria-disabled', 'true')
    await ask.hover()
    const drawn = await ask.evaluate((el, inkVar) => {
      const probe = document.createElement('span')
      probe.style.color = `var(${inkVar})`
      document.body.append(probe)
      const want = getComputedStyle(probe).color
      probe.remove()
      const style = getComputedStyle(el)
      return { border: style.borderTopStyle, color: style.color === want, edge: style.borderTopColor === want, fill: style.backgroundColor }
    }, ink)
    expect(drawn, name).toEqual({ border: 'dashed', color: true, edge: true, fill: 'rgba(0, 0, 0, 0)' })
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations.map((v) => `${name}: ${v.id}`)).toEqual([])
    await saveShot(page, `typed-duck-none-${name}`)
  }
})

// Checks Run code rises with the code keys when an on-screen keyboard opens over the first senior dev note, on a touch phone, the way Safari on an iPhone opens one.
test('runCodeRisesWithKeyboard', async ({ page }, info) => {
  test.skip(info.project.use.hasTouch !== true, 'The code keys show only for a finger')
  await fakeKeyboard(page)
  await page.goto('/tests/e2e/typed.html')
  await expectStandInKeyboard(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Type some Python' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('group', { name: 'Code keys' })).toBeVisible()
  await expectRunCodeRisesWithKeyboard(page)
  await saveShot(page, 'typed-keyboard-rises')
})

// Plays a seeded Beginner run's first tier 4 round on a fresh browser: the walkthrough opens by itself on Basics, leads on to Lists, is stepped through and put away, and the round's code then runs.
test('a Beginner meets the walkthrough on the first tier 4 round, steps through it and runs code', async ({ page }) => {
  test.setTimeout(120_000)
  const csp = cspMessages(page)
  await page.goto('/?seed=e2e-screens&floor=2&room=f2-boss&difficulty=beginner')
  await expect(page.getByRole('heading', { level: 1, name: 'Spaghetti Code Hydra' })).toBeVisible({ timeout: 20_000 })
  const panel = walkthroughPanel(page)
  await expect(panel.getByRole('heading', { name: 'Walkthrough: Basics' })).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'Walkthrough: Basics' })).not.toBeFocused()
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await saveShot(page, 'typed-walkthrough-basics')

  await panel.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(panel.getByText(/^Step 2 of \d$/)).toBeVisible()
  await openWalkthroughLastStep(page)
  await panel.getByRole('button', { name: 'On to Lists' }).click()
  await expect(panel.getByRole('heading', { name: 'Walkthrough: Lists' })).toBeFocused()
  await openWalkthroughLastStep(page)
  await saveShot(page, 'typed-walkthrough-lists-last-step')
  await panel.getByRole('button', { name: 'Got it', exact: true }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Walk me through it' })).toBeFocused()

  await typeCode(page, 'def untangle(heads):\n    return heads')
  await page.getByRole('button', { name: 'Run code' }).click()
  await expect(page.getByRole('list', { name: 'Tests' })).toBeVisible(BOOT_WAIT)
  await expect(page.getByRole('list', { name: 'Tests' }).getByText('Passed', { exact: true }).first()).toBeVisible(BOOT_WAIT)
  expect(csp).toEqual([])
})
