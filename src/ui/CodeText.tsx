/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Draws the game's words with the code in them set as code: a hint, a bug's next move or a senior dev note whose code is marked with backticks.
 * Decision: Version 1.0 (stage 6, Task 11): the screen audit found code set as prose, running into sentences and wrapping in the middle of an expression ("10 / < 10"). The words mark their code with a pair of backticks, which never show; each marked piece is a code element in the code font at the text's own size, so code is never smaller than the words around it. A piece of up to 24 characters (a reference card's line) never wraps; a longer one wraps only between its words, so it can't push the page sideways on a phone. Anything read aloud takes plainWords, the same words with the backticks taken out. Version 1.1 (stage 6, Task 11 fix round 1): a piece of 16 to 24 characters kept on one line still ran past its box at 360 px and text size 1.5, where a line holds about 15 characters of code, so the count is gone; every piece is drawn the same and the style sheet decides: a piece moves to the next line whole, and wraps between its words only when it is wider than a whole line.
 */
import { Fragment } from 'react'

// Gives the words with their code marks taken out, for anything read aloud or compared as plain text.
export function plainWords(text: string): string {
  return text.replaceAll('`', '')
}

// Renders words with each backticked piece as code; the odd pieces of a split on backticks are the code.
export function CodeText({ text }: { text: string }) {
  return (
    <>
      {text.split('`').map((piece, i) =>
        i % 2 === 1 ? (
          <code key={i} className="inline-code">
            {piece}
          </code>
        ) : (
          <Fragment key={i}>{piece}</Fragment>
        ),
      )}
    </>
  )
}
