/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.4
 * Intent: The list of a round's checks: for each value test, what went in, what was expected and what came out, and one line per rule about how the code is written.
 * Decision: Every row says Passed or Didn't pass in words beside the check or cross, so the result never rests on an icon or a color. Rows appear one by one as the screen reveals them; the count shown is the screen's to decide. A printed output row puts Expected and Got next to each other with their real line breaks, so the two can be compared line by line. A failed rule row that carries a why line shows it under the rule as plain secondary text; a passed row holds it back. Version 1.3 (stage 6, Task 11): a printed answer that fails on a round of several lines says in words which line first parts from what was wanted (Line 2 is different., Line 5 is missing. or Line 6 is extra.), and a line that differs is also underlined, dashed, in what was printed. The words carry the meaning, so the mark is never the only signal, and the printed text itself is unchanged. Version 1.4 (stage 7): a printed round's test is called What it prints, in words, where the harness's label (output) read like a name from the code.
 */
import { Fragment } from 'react'
import type { Challenge } from '../../challenges/types.ts'
import { behaviorText } from '../../core/typedFight.ts'
import type { RoundResult } from '../../runner/types.ts'

// Draws a check or a cross in ink.
function Mark({ passed }: { passed: boolean }) {
  return (
    <svg className="test-mark" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d={passed ? 'M4 13l5 5L20 6' : 'M6 6l12 12M18 6L6 18'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// Writes Passed or Didn't pass.
function Verdict({ passed }: { passed: boolean }) {
  return <span className="test-verdict">{passed ? 'Passed' : "Didn't pass"}</span>
}

/** What a printed round's test is called, in place of the harness's own label. */
const PRINTED_LABEL = 'What it prints'

/** Where a printed answer first parts from what was wanted: the line's number, and whether it differs, is missing or is extra. */
interface FirstDifference {
  line: number
  kind: 'different' | 'missing' | 'extra'
}

// Finds the first line where what was printed parts from what was wanted, or null when every line matches or both are a single line, where there is no line to point at.
export function firstDifference(expected: string, got: string): FirstDifference | null {
  const want = expected.split('\n')
  const gave = got === '' ? [] : got.split('\n')
  if (want.length < 2 && gave.length < 2) return null
  for (let i = 0; i < Math.max(want.length, gave.length); i++) {
    if (want[i] === gave[i]) continue
    return { line: i + 1, kind: gave[i] === undefined ? 'missing' : want[i] === undefined ? 'extra' : 'different' }
  }
  return null
}

// Shows what was printed, line by line, with the first line that differs marked by a dashed underline; the words beside it say which line, so the mark is never the only signal.
function GotLines({ got, off }: { got: string; off: FirstDifference | null }) {
  if (got === '') return <code>nothing</code>
  const lines = got.split('\n')
  return (
    <code>
      {lines.map((text, i) => (
        <Fragment key={i}>
          {i > 0 && '\n'}
          <span className={off?.kind === 'different' && off.line === i + 1 ? 'test-line-off' : undefined}>{text}</span>
        </Fragment>
      ))}
    </code>
  )
}

// Counts the rows a result has: its value tests and its behavior checks.
export function rowCount(result: RoundResult): number {
  return result.tests.length + result.behavior.length
}

// Renders the first `shown` rows of a result.
export function TestList({ result, challenge, shown }: { result: RoundResult; challenge: Challenge; shown: number }) {
  const printed = challenge.entry.kind === 'stdout' || undefined
  const rows = [
    ...result.tests.map((test) => {
      const off = printed && !test.passed ? firstDifference(test.expected, test.got) : null
      return (
        <li key={`t-${test.label}-${test.expected}`} className="test-row" data-passed={test.passed} data-printed={printed}>
          <Mark passed={test.passed} /> <Verdict passed={test.passed} /> {printed ? <span className="test-input">{PRINTED_LABEL}</span> : <code className="test-input">{test.label}</code>}{' '}
          <span className="test-values">
            <span className="test-want">
              Expected <code>{test.expected}</code>
            </span>{' '}
            <span className="test-got">
              Got {printed ? <GotLines got={test.got} off={off} /> : <code>{test.got === '' ? 'nothing' : test.got}</code>}
            </span>
          </span>
          {off !== null && (
            <>
              {' '}
              <span className="test-why test-diff">
                Line {off.line} is {off.kind}.
              </span>
            </>
          )}
        </li>
      )
    }),
    ...result.behavior.map((check) => (
      <li key={`b-${check.kind}`} className="test-row" data-passed={check.passed}>
        <Mark passed={check.passed} /> <Verdict passed={check.passed} /> <span>{behaviorText(check, challenge)}</span>
        {!check.passed && check.why !== undefined && (
          <>
            {' '}
            <span className="test-why">{check.why}</span>
          </>
        )}
      </li>
    )),
  ]
  if (rows.length === 0) return null
  return (
    <ul className="test-list" aria-label="Tests">
      {rows.slice(0, shown)}
    </ul>
  )
}
