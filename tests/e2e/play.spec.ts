/*
 * Programmer: Michael Soto
 * Date: 2026-12-16
 * Version: 1.6
 * Intent: Plays the start of the first day end to end on laptop, tablet and phone sizes: start the tutorial, beat the moth with break and prints, read the bug report, pick a reward card, solve the first typed room in real Python and reach the map, with no console errors and no Content Security Policy problems on the way. A second test takes a seeded run past the Logic Bomb in real Python, through the between floors screen and down to the floor 2 map.
 * Decision: The laptop plays with the keyboard alone (focus and Enter, a key to skip each turn) and the tablet and phone play by tapping, so both ways a player moves through the game are covered on the real game page under the site's own Content Security Policy. The moves themselves live in support/play.ts so the Continue run test plays the same way. The floor 2 test opens the seeded run standing in front of its boss (the test build's ?seed= and ?room=), since a whole greedy floor is already played in the game flow unit tests and playing it here would cost minutes on every push; it runs on the laptop and the phone, one of each way of pressing. A tap resolves before the page takes its click (the keyboard's Enter does not), so after Next challenge the phone could type into the wire it just solved, still locked, or before the new wire's starter code went in, and run the wrong code; each wire now waits for its own Challenge heading and, once CodeMirror holds the code (every wire after the first, since the first may still be in the plain box while CodeMirror loads), for its def line before typing and its last line before Run code. Those waits pass on the phone and wire 3 still never shows Continue, and the cause can't be pinned without a browser (the phone is the only project here where CodeMirror edits through Android's EditContext), so when a wire's Next challenge or Continue never shows, the test prints the page's visible text and the editor's exact code to the job log before it fails.
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { saveShot } from './support/shots.ts'
import { BOOT_WAIT, beatTheMoth, press, problems, selectAllCode } from './support/play.ts'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'

/** The projects that walk down to floor 2: a laptop with the keyboard and a phone with taps. */
const FLOOR_2_PROJECTS = ['desktop', 'phone']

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

  await expect(page.getByRole('heading', { level: 1, name: 'Note from the senior dev' })).toBeVisible()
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
    await press(page, page.getByRole('button', { name: 'Run code' }))
    const next = page.getByRole('button', { name: i + 1 < wires.length ? 'Next challenge' : 'Continue' })
    // Diagnostic: on a failed wait, leave what the screen and the editor held in the log, then fail as before.
    await expect(next)
      .toBeVisible(BOOT_WAIT)
      .catch(async (error: unknown) => {
        await logTypedScreen(page, id)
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
