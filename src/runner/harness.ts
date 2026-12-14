/*
 * Programmer: Michael Soto
 * Date: 2026-12-14
 * Version: 1.0
 * Intent: Runs a player's answer against a typed challenge through harness.py in Pyodide, and holds the Rubber Duck's plain-words error lines.
 * Decision: harness.py loads once per Pyodide instance into its own namespace and talks only in JSON text; the ?raw import type-checks in both tsconfigs through the vite/client reference below, the smallest change that covers the node config too.
 */
/// <reference types="vite/client" />
import type { PyodideInterface } from 'pyodide'
import type { Challenge } from '../challenges/types.ts'
import type { RoundResult } from './types.ts'
import harnessSource from './harness.py?raw'

/** The full text of harness.py, for the worker to load. */
export const HARNESS_SOURCE: string = harnessSource

/** The harness's run function, one per Pyodide instance. */
const runners = new WeakMap<PyodideInterface, (payload: string) => string>()

/** The message the sandbox's import blocker raises; it doubles as the plain line for a blocked round. */
const BLOCKED_MESSAGE = "That module isn't available in the dungeon."

/** The TypeError line reads the same with or without a line number, and covers the two usual causes. */
const PLAIN_TYPE_ERROR =
  "Python can't do this with these values. Usually that's mixing kinds, like adding a number to text (convert one with int() or str()), or giving a function a different number of values than its def lists."

/** Hand-written lines for common errors: what usually causes each one and where to look. */
const PLAIN_ERRORS: Record<string, string> = {
  SyntaxError:
    "Python couldn't read this line. That usually means a missing colon, bracket or quote, so check the end of this line and the one just above it.",
  IndentationError:
    "The spaces at the start of this line don't line up. Lines inside a def, if or for need 4 more spaces than the line that opens them.",
  NameError:
    "Python met a name it doesn't know yet. Check the spelling, and make sure the name gets a value before this line uses it.",
  TypeError: PLAIN_TYPE_ERROR,
  ValueError:
    'The value is the right kind but Python still can\'t use it, like int("five"). Check what the value really holds when it reaches this line.',
  IndexError:
    'This line asks for a spot in a list that isn\'t there. Lists start counting at 0, so the last item is at len(items) - 1.',
  ZeroDivisionError:
    'This line divides by zero, which Python refuses to do. Check the number after the / and handle zero before you divide.',
}

/** The same lines for an error Python gave no line number, so none of them points at "this line". */
const PLAIN_ERRORS_NO_LINE: Record<string, string> = {
  SyntaxError:
    "Python couldn't read your code. That usually means a missing colon, bracket or quote, or a character Python doesn't expect, so look over the lines you changed last.",
  IndentationError:
    "The spaces at the start of a line don't line up. Lines inside a def, if or for need 4 more spaces than the line that opens them.",
  NameError:
    "Python met a name it doesn't know yet. Check the spelling, and make sure the name gets a value before your code uses it.",
  TypeError: PLAIN_TYPE_ERROR,
  ValueError:
    'The value is the right kind but Python still can\'t use it, like int("five"). Check what the value really holds when your code uses it.',
  IndexError:
    "Your code asks for a spot in a list that isn't there. Lists start counting at 0, so the last item is at len(items) - 1.",
  ZeroDivisionError:
    'Your code divides by zero, which Python refuses to do. Check the number after the / and handle zero before you divide.',
}

/** The line for any error not listed above. */
const PLAIN_FALLBACK =
  'Python stopped your code on this line. The error name and message say what it tripped on, so start there.'

/** The fallback for an error with no line number. */
const PLAIN_FALLBACK_NO_LINE =
  'Python stopped your code. The error name and message say what it tripped on, so start there.'

// Returns the Rubber Duck's plain-words line for an error name; pass line null when Python gave no line, so the words don't point at one.
export function plainError(name: string, line?: number | null): string {
  if (line === null) return PLAIN_ERRORS_NO_LINE[name] ?? PLAIN_FALLBACK_NO_LINE
  return PLAIN_ERRORS[name] ?? PLAIN_FALLBACK
}

// Loads harness.py into its own namespace on first use with this Pyodide instance and returns its run function.
function harnessFor(py: PyodideInterface): (payload: string) => string {
  let run = runners.get(py)
  if (!run) {
    const namespace = py.globals.get('dict')()
    py.runPython(HARNESS_SOURCE, { globals: namespace, filename: 'harness.py' })
    run = namespace.get('run') as (payload: string) => string
    runners.set(py, run)
  }
  return run
}

// Runs the player's code against the challenge in a fresh Python namespace and returns the round result.
export async function runChallenge(py: PyodideInterface, challenge: Challenge, code: string): Promise<RoundResult> {
  const payload = JSON.stringify({
    code,
    entry: challenge.entry,
    valueTests: challenge.valueTests,
    behaviorChecks: challenge.behaviorChecks,
  })
  const result = JSON.parse(harnessFor(py)(payload)) as RoundResult
  if (result.error) {
    result.error.plain = result.status === 'blocked' ? BLOCKED_MESSAGE : plainError(result.error.name, result.error.line)
  }
  return result
}
