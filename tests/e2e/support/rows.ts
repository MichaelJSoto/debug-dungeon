/*
 * Programmer: Michael Soto
 * Date: 2026-12-17
 * Version: 1.0
 * Intent: Finds the pieces of an element's text that a line wrap has split across rows, for the browser tests that check a wrap never breaks a name, a string or a pair of numbers apart.
 * Decision: The page is asked where each match is drawn, with a Range over the text and its client rects, because a wrap is layout and only a real browser knows where it falls. A match counts as split when its rects sit on more than one row. Matches are found in the element's text with all its text nodes joined, so a <wbr> or React's separate text nodes never hide one.
 */
import type { Locator } from '@playwright/test'

/** Returns every match of the pattern, in every element the locator finds, that the page draws across more than one row. */
export async function splitAcrossRows(locator: Locator, pattern: RegExp): Promise<string[]> {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`
  return locator.evaluateAll(
    (els, { source, flags }) => {
      const split: string[] = []
      for (const el of els) {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        const nodes: Text[] = []
        for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) nodes.push(node as Text)
        // Turns an offset in the joined text into the text node that holds it and the offset inside that node.
        const at = (offset: number): [Text, number] => {
          for (const node of nodes) {
            if (offset <= node.data.length) return [node, offset]
            offset -= node.data.length
          }
          const last = nodes[nodes.length - 1]
          return [last, last.data.length]
        }
        const text = nodes.map((node) => node.data).join('')
        for (const match of text.matchAll(new RegExp(source, flags))) {
          const range = document.createRange()
          range.setStart(...at(match.index))
          range.setEnd(...at(match.index + match[0].length))
          const tops = [...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => rect.top)
          if (Math.max(...tops) - Math.min(...tops) > 2) split.push(match[0])
        }
      }
      return split
    },
    { source: pattern.source, flags },
  )
}
