/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.3
 * Intent: Checks that code marked in the game's words (hints, a bug's next move, the senior dev's notes) is drawn in the code font as code, and that every such string marks its code in pairs.
 * Decision: Version 1.0 (stage 6, Task 11): the screen audit found code set as prose, wrapping in the middle of an expression. The words mark code with backticks, which never show; a short piece of code never wraps, and a long one wraps only between its words. The content checks read the strings themselves, so a later edit that leaves a backtick open fails here. Version 1.1 (stage 6, Task 11 fix round 1): the length mark is gone, and the style sheet's rule for inline code is read here: a box no wider than its line that moves to the next line whole, wrapping between its words only when wider than a line. Version 1.2 (stage 6, Task 11 fix round 2): a long piece offers a break after a call's opening bracket and after a dot before a name, through the helper The Repo's examples use, and the punctuation straight after a piece stays on its line; both are checked on the markup, with the text read aloud unchanged. Version 1.3 (stage 6, Task 11 fix round 3): the span that kept punctuation on its code piece's line is gone, since it pushed the punctuation past the line's edge when the piece filled a line, so the check now makes sure punctuation after a piece is plain text beside it.
 */
import { readFileSync } from 'node:fs'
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

// Checks every piece of code is drawn the same way, whatever its length: the rule in the style sheet decides where it may wrap, not a count of characters.
test('no piece of code carries a length mark', () => {
  const { container } = render(<CodeText text="Return `[part.upper() for part in parts if part != &quot;&quot;]` or `x`." />)
  for (const code of container.querySelectorAll('code')) expect(code).not.toHaveAttribute('data-long')
})

// Checks inline code is a box that moves to the next line whole, may never be wider than its line, wraps between its words only when wider than a line, and breaks a single word only as the last resort, so at 360 px and text size 1.5 it never pushes a hint, a note or the page sideways.
test('inline code moves to the next line whole and never runs past its box', () => {
  const css = readFileSync('src/ui/components.css', 'utf8')
  const rule = css.match(/\n\.inline-code \{[^}]*\}/)?.[0] ?? ''
  expect(rule).toContain('display: inline-block;')
  expect(rule).toContain('max-width: 100%;')
  expect(rule).toContain('white-space: normal;')
  expect(rule).toContain('overflow-wrap: anywhere;')
  expect(rule).not.toContain('nowrap')
  expect(css).not.toContain('.inline-code[data-long]')
})

// Checks a long piece of code offers a break after a call's opening bracket and after a dot before a name, the way The Repo's examples do, and nowhere inside a string, a number or an empty call; a <wbr> adds no character, so the code reads as one piece.
test('long code offers a break after a call opens and after a dot before a name', () => {
  const { container } = render(<CodeText text="Use `kept.append(head)` and `int()` and `round(3.5)` and `print(&quot;a.b(c&quot;)`." />)
  const codes = [...container.querySelectorAll('code')]
  expect(codes.map((c) => c.innerHTML)).toEqual([
    'kept.<wbr>append(<wbr>head)',
    'int()',
    'round(<wbr>3.5)',
    'print(<wbr>"a.b(c")',
  ])
  expect(codes.map((c) => c.textContent)).toEqual(['kept.append(head)', 'int()', 'round(3.5)', 'print("a.b(c")'])
  expect(container.textContent).toBe('Use kept.append(head) and int() and round(3.5) and print("a.b(c").')
})

// Checks punctuation after a piece of code is plain text beside it, with no span that never wraps: a piece that fills a whole line at 360 px and text size 1.5 would push a full stop held to it past the line's edge, which is worse than the full stop wrapping to the next line.
test('punctuation after code is plain text that may wrap', () => {
  const { container } = render(<CodeText text="Try `x`. Then `y`), `z` and `w`" />)
  expect(container.querySelector('.code-run')).toBeNull()
  for (const code of container.querySelectorAll('code')) expect(code.parentElement).toBe(container)
  expect(container.textContent).toBe('Try x. Then y), z and w')
  expect(readFileSync('src/ui/components.css', 'utf8')).not.toMatch(/\.code-run \{/)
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
