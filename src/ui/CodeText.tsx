/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.3
 * Intent: Draws the game's words with the code in them set as code: a hint, a bug's next move or a senior dev note whose code is marked with backticks.
 * Decision: Version 1.0 (stage 6, Task 11): the screen audit found code set as prose, running into sentences and wrapping in the middle of an expression ("10 / < 10"). The words mark their code with a pair of backticks, which never show; each marked piece is a code element in the code font at the text's own size, so code is never smaller than the words around it. A piece of up to 24 characters (a reference card's line) never wraps; a longer one wraps only between its words, so it can't push the page sideways on a phone. Anything read aloud takes plainWords, the same words with the backticks taken out. Version 1.1 (stage 6, Task 11 fix round 1): a piece of 16 to 24 characters kept on one line still ran past its box at 360 px and text size 1.5, where a line holds about 15 characters of code, so the count is gone; every piece is drawn the same and the style sheet decides: a piece moves to the next line whole, and wraps between its words only when it is wider than a whole line. Version 1.2 (stage 6, Task 11 fix round 2): a piece wider than a line, such as kept.append(head) at 360 px and text size 1.5, broke at whatever character filled the line, so the pieces now offer the break points The Repo's examples use, from one shared helper, withBreaks: a <wbr> after a call's opening bracket and after a dot before a name, never inside a string; the style sheet's anywhere break stays as the last resort. A <wbr> adds no character, so a screen reader still reads the piece as one. A full stop, comma or closing bracket straight after a piece shares a span with it that never wraps, so it never starts a line alone; the piece inside still wraps on its own. Version 1.3 (stage 6, Task 11 fix round 3): that span is gone. A piece that fills a whole line at 360 px and text size 1.5, as in the Ghost's, the Wraith's, the Toad's and the Memory Leak's full hints, pushed the full stop or comma held to it past the line's edge, which is worse than the punctuation now and then starting the next line; punctuation after a piece is plain text again.
 */
import { Fragment } from 'react'
import type { ReactNode } from 'react'

// Gives the words with their code marks taken out, for anything read aloud or compared as plain text.
export function plainWords(text: string): string {
  return text.replaceAll('`', '')
}

// Splits a piece of code with a <wbr> after each opening bracket that starts a call's arguments and after each dot before a name, outside any string or comment, so a wrap can fall between a call and what it is given or between a name and what it holds, and keeps a comment's # with the word after it in a span of its own. A <wbr> and a span add no character, so copied code and anything read aloud are unchanged.
export function withBreaks(code: string): ReactNode[] {
  const parts: ReactNode[] = []
  let quote: string | null = null
  let from = 0
  for (let i = 0; i < code.length; i++) {
    const ch = code[i]
    if (quote !== null) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '#') {
      const start = /^#\s*\S*/.exec(code.slice(i))![0]
      parts.push(code.slice(from, i), <span key={i} className="ref-comment">{start}</span>)
      from = i + start.length
      break
    } else if ((ch === '(' && code[i + 1] !== ')') || (ch === '.' && /[A-Za-z_]/.test(code[i + 1] ?? ''))) {
      parts.push(code.slice(from, i + 1), <wbr key={i} />)
      from = i + 1
    }
  }
  if (from < code.length) parts.push(code.slice(from))
  return parts
}

// Renders words with each backticked piece as code; the odd pieces of a split on backticks are the code.
export function CodeText({ text }: { text: string }) {
  return (
    <>
      {text.split('`').map((piece, i) =>
        i % 2 === 0 ? (
          <Fragment key={i}>{piece}</Fragment>
        ) : (
          <code key={i} className="inline-code">
            {withBreaks(piece)}
          </code>
        ),
      )}
    </>
  )
}
