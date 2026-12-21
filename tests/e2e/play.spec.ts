/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.14
 * Intent: Plays the start of the first day end to end on laptop, tablet and phone sizes: start the tutorial, beat the moth with break and prints, read the bug report, pick a reward card, solve the first typed room in real Python and reach the map, with no console errors and no Content Security Policy problems on the way. A second test takes a seeded run past the Logic Bomb in real Python, through the between floors screen and down to the floor 2 map.
 * Decision: The laptop plays with the keyboard alone (focus and Enter, a key to skip each turn) and the tablet and phone play by tapping, so both ways a player moves through the game are covered on the real game page under the site's own Content Security Policy. The moves themselves live in support/play.ts so the Continue run test plays the same way. The floor 2 test opens the seeded run standing in front of its boss (the test build's ?seed= and ?room=), since a whole greedy floor is already played in the game flow unit tests and playing it here would cost minutes on every push; it runs on the laptop and the phone, one of each way of pressing. A tap resolves before the page takes its click (the keyboard's Enter does not), so after Next challenge the phone could type into the wire it just solved, still locked, or before the new wire's starter code went in, and run the wrong code; each wire now waits for its own Challenge heading and, once CodeMirror holds the code (every wire after the first, since the first may still be in the plain box while CodeMirror loads), for its def line before typing and its last line before Run code. Those waits pass on the phone and wire 3 still never shows Continue, and the cause can't be pinned without a browser (the phone is the only project here where CodeMirror edits through Android's EditContext), so when a wire's Next challenge or Continue never shows, the test prints the page's visible text and the editor's exact code to the job log before it fails. The log from run 49871687410 shows the third wire's Run code press never reached the screen: Checks left still 5, no test rows, HP and Bug Bounty unchanged, the live region still holding the second wire's "Every check passed." (Run code would have replaced it with "Running your code."), and focus on the page body, which a press on the button would have moved to the button. The round logic reaches Continue on the last wire when a touch press does arrive (typed.test.tsx), so the floor 2 test now also records where each press lands (pointer, touch, mouse, click and focus events with their targets, points and scroll) and the layout of Run code and the code keys just before each Run code press, and prints both when a wire never passes. That log showed the tap at Run code's center landing on the fixed code keys row, which covered Run code's lower half on the third wire, the tallest page; the screen now keeps the run row above the keys, and on the phone each wire checks Run code is clear of the row before it is pressed. Version 1.9 (stage 5, Task 8): a run is three floors long, so two more tests follow the same pattern on the laptop and the phone. One opens a seeded run in front of the Hydra on floor 2 (?floor=2), beats its three heads in real Python and walks down to the Floor 3 map. The other opens the Memory Leak on floor 3 (?floor=3), misses its first round once on purpose (the newline left on the line) so the real runner's miss costs 5 and the screen says the next one costs 7 with the water a level up, then solves all three rounds and ends the run won. Every screen past the title is lazy, so each step waits for the next screen's own heading or button before any key press or tap. Version 1.10 (stage 5 fix round 1): the leak line is found by its own class, since the screen reader live region repeats the same words and a page-wide text match found both. Version 1.11 (stage 5, Task 10 fix round 3): the senior dev's note is found by its exact name, since a role search otherwise matches any part of a name and the Rubber Duck's gift note is a second note region in the tutorial. Version 1.12 (stage 5, Task 12 fix round 1): the Leak's first miss costs 4 and the next 5. Version 1.13 (stage 5): the Memory Leak also plays on the iPhone in WebKit, the one browser floor 3 had never been played in; it starts in front of the boss, so it adds one Python boot to that project, not a walk down three floors. Version 1.14 (stage 6, Task 11): a first-day typed room is now headed Type some Python.
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { saveShot } from './support/shots.ts'
import { BOOT_WAIT, beatTheMoth, expectRunCodeClear, press, problems, selectAllCode } from './support/play.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { starterCode } from '../../src/core/starterCode.ts'

/** The projects that walk down to floor 2: a laptop with the keyboard and a phone with taps. */
const FLOOR_2_PROJECTS = ['desktop', 'phone']

/** The projects that play the Memory Leak: the floor 2 pair plus the iPhone in WebKit, so the last boss is played in Safari's engine too. */
const LEAK_PROJECTS = [...FLOOR_2_PROJECTS, 'webkit-phone']

// Diagnostic for the phone's floor 2 failure: prints the page's visible text (test rows, error notes, which button shows) and the editor's exact code, quoted so spaces and line breaks show, to the CI job log.
async function logTypedScreen(page: Page, wire: string): Promise<void> {
  const seen = await page.evaluate(() => {
    const lines = [...document.querySelectorAll('.cm-content .cm-line')].map((line) => line.textContent ?? '')
    const plain = document.querySelector<HTMLTextAreaElement>('.editor-box textarea')
    return {
      screen: document.body.innerText,
      code: lines.length > 0 ? lines.join('\n') : (plain?.value ?? '(no editor on screen)'),
      focus: document.activeElement?.outerHTML.slice(0, 120) ?? '(nothing focused)',
    }
  })
  console.log(`[floor 2, ${wire}] page text:\n${seen.screen}\n[floor 2, ${wire}] editor code: ${JSON.stringify(seen.code)}\n[floor 2, ${wire}] focus: ${seen.focus}`)
}

// Diagnostic for the phone's floor 2 failure: before any page script runs, records every press event (pointer, touch, mouse, click, focus) with its target, point and scroll, plus page and visual viewport scrolls, so a press that lands somewhere other than Run code shows where it went.
async function recordPresses(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const log: string[] = []
    const seen = { count: 0 }
    Object.assign(window, { __presses: log, __pressCount: seen })
    // Names an event target the way a selector would, with its own text when it is short.
    const name = (target: EventTarget | null): string => {
      if (!(target instanceof Element)) return target === window ? 'window' : target === document ? 'document' : String(target)
      const classes = typeof target.className === 'string' && target.className.trim() !== '' ? `.${target.className.trim().split(/\s+/).join('.')}` : ''
      const text = target.children.length === 0 && target.textContent ? ` "${target.textContent.slice(0, 24)}"` : ''
      return `${target.tagName.toLowerCase()}${classes}${text}`
    }
    // Adds one numbered line to the log and keeps only the latest 400.
    const note = (line: string) => {
      log.push(`#${seen.count++} ${Math.round(performance.now())}ms ${line}`)
      if (log.length > 400) log.shift()
    }
    for (const type of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click', 'focusin']) {
      // Records the event's target, its point and the page scroll at that moment.
      addEventListener(
        type,
        (event) => {
          const point = event instanceof MouseEvent ? event : (event as TouchEvent).changedTouches?.[0]
          const at = point ? `at ${Math.round(point.clientX)},${Math.round(point.clientY)}` : 'at -'
          note(`${type} ${name(event.target)} ${at} scrollY ${Math.round(scrollY)}`)
        },
        true,
      )
    }
    // Records a page scroll.
    addEventListener('scroll', () => note(`scroll scrollY ${Math.round(scrollY)}`), true)
    // Records a visual viewport change, which moves the code keys row.
    const viewportNote = (kind: string) => () => note(`visualViewport ${kind} height ${Math.round(visualViewport?.height ?? 0)} offsetTop ${Math.round(visualViewport?.offsetTop ?? 0)}`)
    visualViewport?.addEventListener('resize', viewportNote('resize'))
    visualViewport?.addEventListener('scroll', viewportNote('scroll'))
  })
}

// Diagnostic for the phone's floor 2 failure: describes where Run code, the code keys and the editor sit, the scroll and viewport, and what is under Run code's center, just before it is pressed.
async function runCodeLayout(page: Page): Promise<string> {
  return page.evaluate(() => {
    // Writes an element's box as top, bottom, left and right in CSS px.
    const box = (el: Element | null) => {
      if (!el) return 'none'
      const r = el.getBoundingClientRect()
      return `top ${Math.round(r.top)} bottom ${Math.round(r.bottom)} left ${Math.round(r.left)} right ${Math.round(r.right)}`
    }
    const run = [...document.querySelectorAll('.run-row button')].find((b) => b.textContent === 'Run code') ?? null
    const r = run?.getBoundingClientRect()
    const under = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null
    const presses = (window as unknown as { __pressCount?: { count: number } }).__pressCount?.count ?? 0
    return [
      `Run code ${box(run)}, aria-disabled ${run?.getAttribute('aria-disabled') ?? 'none'}`,
      `under its center: ${under ? `${under.tagName.toLowerCase()} class "${under.getAttribute('class') ?? ''}" "${(under.textContent ?? '').slice(0, 24)}"` : 'nothing'}`,
      `code keys ${box(document.querySelector('.code-keys'))}, editor ${box(document.querySelector('.editor-box'))}`,
      `scrollY ${Math.round(scrollY)} of ${document.documentElement.scrollHeight - innerHeight}, innerHeight ${innerHeight}, visualViewport ${Math.round(visualViewport?.height ?? 0)} offsetTop ${Math.round(visualViewport?.offsetTop ?? 0)}`,
      `editor locked ${document.querySelector('.editor-box')?.hasAttribute('data-locked') ?? false}, focus ${document.activeElement?.tagName.toLowerCase() ?? 'none'}`,
      `press events so far: ${presses}`,
    ].join('\n')
  })
}

// Diagnostic for the phone's floor 2 failure: prints the layout seen before Run code was pressed, the layout now, and every press event since then.
async function logPresses(page: Page, wire: string, before: string, fromLine: number): Promise<void> {
  const presses = await page.evaluate(() => (window as unknown as { __presses?: string[] }).__presses ?? [])
  const after = await runCodeLayout(page)
  const since = presses.filter((line) => Number(line.slice(1, line.indexOf(' '))) >= fromLine - 5)
  console.log(`[floor 2, ${wire}] before Run code:\n${before}\n[floor 2, ${wire}] now:\n${after}\n[floor 2, ${wire}] press events from just before Run code:\n${since.join('\n')}`)
}

// Plays from the title to the map after the first typed room.
test('the first day plays from the title to the map with no errors', async ({ page }) => {
  test.setTimeout(180_000)
  const found = problems(page)
  await page.goto('/')
  await press(page, page.getByRole('button', { name: 'Start your first day' }))
  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await press(page, page.locator('.room[data-state="next"]'))
  await expect(page.locator('.arena canvas')).toHaveCount(1)
  await saveShot(page, 'play-moth')

  await beatTheMoth(page)
  await saveShot(page, 'play-report')
  await press(page, page.getByRole('button', { name: 'Continue' }))

  await expect(page.getByRole('heading', { level: 1, name: 'Pick a card' })).toBeVisible()
  await press(page, page.getByRole('group', { name: 'Cards on offer' }).getByRole('button').first())
  await press(page, page.getByRole('button', { name: 'Add to deck' }))
  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await press(page, page.locator('.room[data-state="next"]'))

  await expect(page.getByRole('heading', { level: 1, name: 'Type some Python' })).toBeVisible()
  const editor = page.getByRole('textbox', { name: 'Your Python' })
  await editor.focus()
  await selectAllCode(page)
  await page.keyboard.insertText('def add_bonus(text):\n    return int(text) + 3')
  await press(page, page.getByRole('button', { name: 'Run code' }))
  await expect(page.getByRole('list', { name: 'Tests' }).getByText('Passed', { exact: true })).toHaveCount(3, BOOT_WAIT)
  await saveShot(page, 'play-typed-passed')
  await press(page, page.getByRole('button', { name: 'Continue' }))

  await expect(page.getByRole('heading', { level: 1, name: 'The floor map' })).toBeVisible()
  await expect(page.locator('.room[data-state="done"]')).toHaveCount(2)
  expect(found).toEqual([])
})

// Beats a seeded run's Logic Bomb with each wire's reference answer in real Python, then goes down to floor 2.
test('a seeded run beats the Logic Bomb and goes down to floor 2', async ({ page }) => {
  test.skip(!FLOOR_2_PROJECTS.includes(test.info().project.name), 'The laptop and the phone cover both ways of pressing.')
  test.setTimeout(240_000)
  const found = problems(page)
  await recordPresses(page)
  await page.goto('/?seed=floor-two-e2e&room=boss')
  await expect(page.getByRole('heading', { level: 1, name: 'Logic Bomb' })).toBeVisible()
  const wires = ['bomb-1', 'bomb-2', 'bomb-3']
  for (const [i, id] of wires.entries()) {
    const lines = PYTHON_CHALLENGES[id].reference.split('\n')
    const editor = page.getByRole('textbox', { name: 'Your Python' })
    await expect(page.getByRole('heading', { level: 2, name: `Challenge ${i + 1} of ${wires.length}` })).toBeVisible()
    if (i > 0) await expect(editor).toContainText(lines[0])
    await editor.focus()
    await selectAllCode(page)
    await page.keyboard.insertText(PYTHON_CHALLENGES[id].reference)
    if (i > 0) await expect(editor).toContainText(lines[lines.length - 1].trim())
    const before = await runCodeLayout(page)
    const fromLine = await page.evaluate(() => (window as unknown as { __pressCount?: { count: number } }).__pressCount?.count ?? 0)
    if (await page.getByRole('group', { name: 'Code keys' }).isVisible()) await expectRunCodeClear(page)
    await press(page, page.getByRole('button', { name: 'Run code' }))
    const next = page.getByRole('button', { name: i + 1 < wires.length ? 'Next challenge' : 'Continue' })
    // Diagnostic: on a failed wait, leave what the screen and the editor held in the log, then fail as before.
    await expect(next)
      .toBeVisible(BOOT_WAIT)
      .catch(async (error: unknown) => {
        await logTypedScreen(page, id)
        await logPresses(page, id, before, fromLine)
        throw error
      })
    await press(page, next)
  }

  await expect(page.getByRole('heading', { level: 2, name: 'What it did' })).toBeVisible()
  await press(page, page.getByRole('button', { name: 'Continue' }))
  await expect(page.getByRole('heading', { level: 1, name: 'Floor 1 cleared' })).toBeVisible()
  await expect(page.locator('[data-variant="accent"]')).toHaveCount(1)
  await saveShot(page, 'play-between-floors')
  await press(page, page.getByRole('button', { name: 'Go down to floor 2' }))

  await expect(page.getByRole('heading', { level: 1, name: 'Floor 2 map' })).toBeVisible()
  await expect(page.locator('.room[data-state="next"]')).toHaveCount(1)
  await expect(page.locator('.room[data-room="f2-start"]')).toHaveAttribute('data-state', 'next')
  await saveShot(page, 'play-floor-2-map')
  expect(found).toEqual([])
})

// Types a challenge's code into the editor once its round is showing: waits for the round's heading and, after the first round, its starter def line, so a press never types into the round before.
async function typeRound(page: Page, id: string, round: number, rounds: number, code: string): Promise<void> {
  const editor = page.getByRole('textbox', { name: 'Your Python' })
  await expect(page.getByRole('heading', { level: 2, name: `Challenge ${round + 1} of ${rounds}` })).toBeVisible()
  const firstLine = starterCode(PYTHON_CHALLENGES[id]).split('\n')[0]
  if (round > 0 && firstLine !== '') await expect(editor).toContainText(firstLine)
  await editor.focus()
  await selectAllCode(page)
  await page.keyboard.insertText(code)
  const lines = code.split('\n')
  await expect(editor).toContainText(lines[lines.length - 1].trim())
  if (await page.getByRole('group', { name: 'Code keys' }).isVisible()) await expectRunCodeClear(page)
}

// Solves every round of a typed room with each challenge's reference answer in real Python, pressing Next challenge and finally Continue.
async function solveRoom(page: Page, ids: string[]): Promise<void> {
  for (const [i, id] of ids.entries()) {
    await typeRound(page, id, i, ids.length, PYTHON_CHALLENGES[id].reference)
    const before = await runCodeLayout(page)
    const fromLine = await page.evaluate(() => (window as unknown as { __pressCount?: { count: number } }).__pressCount?.count ?? 0)
    await press(page, page.getByRole('button', { name: 'Run code' }))
    const next = page.getByRole('button', { name: i + 1 < ids.length ? 'Next challenge' : 'Continue' })
    // Diagnostic: on a failed wait, leave what the screen and the editor held in the log, then fail.
    await expect(next)
      .toBeVisible(BOOT_WAIT)
      .catch(async (error: unknown) => {
        await logTypedScreen(page, id)
        await logPresses(page, id, before, fromLine)
        throw error
      })
    await press(page, next)
  }
}

// Beats a seeded run's Hydra with each head's reference answer in real Python, then goes down to the Floor 3 map.
test('a seeded run beats the Hydra and goes down to floor 3', async ({ page }) => {
  test.skip(!FLOOR_2_PROJECTS.includes(test.info().project.name), 'The laptop and the phone cover both ways of pressing.')
  test.setTimeout(240_000)
  const found = problems(page)
  await recordPresses(page)
  await page.goto('/?seed=floor-three-e2e&floor=2&room=f2-boss')
  await expect(page.getByRole('heading', { level: 1, name: 'Spaghetti Code Hydra' })).toBeVisible()
  await solveRoom(page, ['hydra-1', 'hydra-2', 'hydra-3'])

  await expect(page.getByRole('heading', { level: 2, name: 'What it did' })).toBeVisible()
  await press(page, page.getByRole('button', { name: 'Continue' }))
  await expect(page.getByRole('heading', { level: 1, name: 'Floor 2 cleared' })).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Note from the senior dev', exact: true })).toContainText('the Memory Leak waits at the end')
  await expect(page.locator('[data-variant="accent"]')).toHaveCount(1)
  await saveShot(page, 'play-between-floors-3')
  await press(page, page.getByRole('button', { name: 'Go down to floor 3' }))

  await expect(page.getByRole('heading', { level: 1, name: 'Floor 3 map' })).toBeVisible()
  await expect(page.locator('.room[data-state="next"]')).toHaveCount(1)
  await expect(page.locator('.room[data-room="f3-start"]')).toHaveAttribute('data-state', 'next')
  await saveShot(page, 'play-floor-3-map')
  expect(found).toEqual([])
})

// Misses the Memory Leak's first round once in real Python, sees the miss cost 4 and the next one rise to 5, then solves all three rounds and ends the run won.
test('the Memory Leak rises on a miss and the run ends won', async ({ page }) => {
  test.skip(!LEAK_PROJECTS.includes(test.info().project.name), 'The laptop, the phone and the iPhone cover both ways of pressing and both engines a phone uses.')
  test.setTimeout(240_000)
  const found = problems(page)
  await recordPresses(page)
  await page.goto('/?seed=floor-three-e2e&floor=3&room=f3-boss')
  await expect(page.getByRole('heading', { level: 1, name: 'Memory Leak' })).toBeVisible()
  await expect(page.locator('.leak-sketch')).toHaveAttribute('data-level', '0')
  const hpLine = page.locator('.hp-line')
  const hpBefore = Number((await hpLine.textContent())!.match(/HP (\d+)/)![1])

  const leaky = ['def first_line(path):', '    with open(path) as f:', '        return f.readline()'].join('\n')
  await typeRound(page, 'leak-1', 0, 3, leaky)
  await press(page, page.getByRole('button', { name: 'Run code' }))
  await expect(page.locator('.leak-words', { hasText: 'The leak rises: the next miss costs 5' })).toBeVisible(BOOT_WAIT)
  await expect(hpLine).toContainText(`HP ${hpBefore - 4} of`)
  await expect(page.locator('.leak-sketch')).toHaveAttribute('data-level', '1')
  await expect(page.getByText('A miss costs 5 HP, and each miss adds 1 HP to the next one.')).toBeVisible()
  await saveShot(page, 'play-memory-leak-risen')

  await solveRoom(page, ['leak-1', 'leak-2', 'leak-3'])
  await expect(page.getByRole('heading', { level: 1, name: 'Memory Leak' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'What it did' })).toBeVisible()
  await press(page, page.getByRole('button', { name: 'Continue' }))
  await expect(page.getByRole('heading', { level: 1, name: 'Run won' })).toBeVisible()
  await expect(page.getByText('The Memory Leak is plugged.')).toBeVisible()
  await saveShot(page, 'play-run-won-floor-3')
  expect(found).toEqual([])
})
