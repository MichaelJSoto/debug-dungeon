/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.0
 * Intent: Checks that code marked in the game's words (hints, a bug's next move, the senior dev's notes) is drawn in the code font as code, and that every such string marks its code in pairs.
 * Decision: Version 1.0 (stage 6, Task 11): the screen audit found code set as prose, wrapping in the middle of an expression. The words mark code with backticks, which never show; a short piece of code never wraps, and a long one wraps only between its words. The content checks read the strings themselves, so a later edit that leaves a backtick open fails here.
 */
import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import { PYTHON_CHALLENGES } from '../../src/challenges/python/index.ts'
import { SENIOR_DEV_NOTES } from '../../src/content/seniorDevNotes.ts'
import { BUGS } from '../../src/core/bugs.ts'
import { CodeText, plainWords } from '../../src/ui/CodeText.tsx'

// Lists every string that marks its code with backticks: the hints, the bugs' intent words and the senior dev's note lines.
function markedStrings(): [string, string][] {
  const hints = Object.values(PYTHON_CHALLENGES).flatMap((c) => [[`${c.id} syntax`, c.hints.syntax], [`${c.id} full`, c.hints.full]] as [string, string][])
  const intents = Object.values(BUGS).flatMap((b) => Object.entries(b.intentText).map(([kind, words]) => [`${b.id} ${kind}`, words!] as [string, string]))
  const notes = Object.entries(SENIOR_DEV_NOTES).flatMap(([key, note]) => note.lines.map((line, i) => [`${key} ${i}`, line] as [string, string]))
  return [...hints, ...intents, ...notes]
}

// Checks marked code is drawn as code elements and the backticks never show.
test('CodeText draws marked code as code and drops the backticks', () => {
  const { container } = render(<CodeText text="elif checks a new condition. So `10 < 10` is False." />)
  expect(container.textContent).toBe('elif checks a new condition. So 10 < 10 is False.')
  expect([...container.querySelectorAll('code')].map((c) => c.textContent)).toEqual(['10 < 10'])
  expect(container.querySelector('code')).toHaveClass('inline-code')
})

// Checks a long piece of code is marked so it may wrap between its words, while a short one keeps on one line.
test('a long piece of code may wrap between its words', () => {
  const { container } = render(<CodeText text="Return `[part.upper() for part in parts if part != &quot;&quot;]` or `x`." />)
  const [long, short] = container.querySelectorAll('code')
  expect(long).toHaveAttribute('data-long')
  expect(short).not.toHaveAttribute('data-long')
})

// Checks plainWords gives the words with the backticks taken out, for anything read aloud.
test('plainWords drops the backticks', () => {
  expect(plainWords('Wrap it in `int()` first.')).toBe('Wrap it in int() first.')
})

// Checks every hint, intent and note marks its code in pairs, so no backtick is ever left to show.
test.each(markedStrings())('%s marks its code in pairs', (_name, text) => {
  expect((text.match(/`/g) ?? []).length % 2).toBe(0)
})

// Checks the strings the audit named mark their code, so it is drawn in the code font and never wraps mid-expression.
test('the hints, intents and notes the audit named mark their code', () => {
  expect(PYTHON_CHALLENGES['tutorial-t2'].hints.syntax).toContain('`10 < 10`')
  expect(PYTHON_CHALLENGES['bomb-2'].hints.syntax).toContain('`for wire in wires:`')
  expect(PYTHON_CHALLENGES['bomb-2'].hints.syntax).toContain('`count += 1`')
  expect(BUGS.nullPointerBeetle.intentText.nullPoint).toContain('`if x is not None`')
  expect(BUGS.typoTermite.intentText.rename).toContain('`print(x)`')
  expect(SENIOR_DEV_NOTES['tut-t1'].lines.join(' ')).toContain('`int()`')
})
