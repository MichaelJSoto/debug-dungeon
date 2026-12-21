/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.5
 * Intent: Runs a player's answer against a typed challenge through harness.py in Pyodide, and holds the free one-line plain note shown with every error.
 * Decision: harness.py is compiled once per Pyodide instance and run with the builtin exec into a fresh namespace, then reused until resetHarness asks for a new one, so loading it never goes through Python code a round could have changed; it talks only in JSON text. The ?raw import type-checks in both tsconfigs through the vite/client reference below. Version 1.1 (stage 5): every round runs in a fresh scratch folder made and removed here from JavaScript, and harness.py gets the player's recursion limit and the scratch path in its payload; the limit lives here because the sandbox core imports this file, and the core re-exports it. Version 1.2 (stage 5, Task 9): these short lines are the free note every error gets; the Rubber Duck's longer lines live in duck.ts, which only the typed screen loads, so nothing here changed but these comments. Version 1.3 (stage 5): floor 3 teaches recursion, so RecursionError gets its own free line about a base case instead of the fallback, which told the player to read a message the screen doesn't show; it names the idea without giving the fix, and the Duck still explains it in full. Version 1.4 (stage 6, Task 6): the payload names the file clash error, and a clash harness.py reports (a printed-output round whose tests need two different files with the same name) gets its own plain line saying the mistake is the dungeon's; only a clash with no line counts, so an exception the player names FileClash still gets the usual line. Version 1.5 (stage 6, Task 11): a def, class, if, for or other block with no line of code under it (Python's expected an indented block, with nothing but blanks and comments after the line that opens it) gets its own free line, The def on line 1 has nothing inside it yet. Add a line under it, indented 4 spaces., in place of the line about spaces that don't line up, since nothing is there to line up. A body that is there but not indented keeps the spaces line. The player's code is passed to the line picker for this.
 */
/// <reference types="vite/client" />
import type { PyodideInterface } from 'pyodide'
import type { PyCallable, PyProxy } from 'pyodide/ffi'
import type { Challenge } from '../challenges/types.ts'
import type { RoundResult } from './types.ts'
import { BLOCKED_MESSAGE, FILE_CLASH_ERROR, FILE_CLASH_MESSAGE } from './messages.ts'
import { SCRATCH, enterScratch, fsOf, leaveScratch } from './files.ts'
import harnessSource from './harness.py?raw'

/**
 * The recursion limit while the player's code runs (the harness's own code keeps the interpreter's). Measured Dec 20 in real
 * Pyodide 314.0.8 under Node 22: a plain bottomless recursion stays a RecursionError up to a limit of 6,258 on Node's main
 * thread (and past 19,962 in a worker thread), and one that goes through C on every call (repr) up to 1,718. Browsers and
 * phones have smaller stacks than Node, so the limit is half the lowest Node figure, capped at 400; every tier 7 answer
 * needs a depth under 20.
 */
export const PLAYER_RECURSION_LIMIT = 400

/** The full text of harness.py, for the worker to load. */
export const HARNESS_SOURCE: string = harnessSource

/** What one Pyodide instance keeps to load the harness: its compiled code, the original exec and dict, and the current run function. */
interface HarnessCache {
  code: PyProxy
  exec: PyCallable
  dict: PyCallable
  run: PyCallable | null
}

/** The harness cache, one per Pyodide instance. */
const caches = new WeakMap<PyodideInterface, HarnessCache>()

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
  RecursionError:
    'This line calls a function that keeps calling itself and never stops, so Python gave up. A recursive function needs a base case: an if that returns before it calls itself again.',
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
  RecursionError:
    'Your code calls a function that keeps calling itself and never stops, so Python gave up. A recursive function needs a base case: an if that returns before it calls itself again.',
}

/** The line for any error not listed above. */
const PLAIN_FALLBACK =
  'Python stopped your code on this line. The error name and message say what it tripped on, so start there.'

/** The fallback for an error with no line number. */
const PLAIN_FALLBACK_NO_LINE =
  'Python stopped your code. The error name and message say what it tripped on, so start there.'

// Returns the free plain-words note for an error name; pass line null when Python gave no line, so the words don't point at one.
export function plainError(name: string, line?: number | null): string {
  if (line === null) return PLAIN_ERRORS_NO_LINE[name] ?? PLAIN_FALLBACK_NO_LINE
  return PLAIN_ERRORS[name] ?? PLAIN_FALLBACK
}

// Says that a block has nothing inside it, for Python's "expected an indented block after ..." when no line of code follows the one that opens it; null for every other error, including a body that is there but not indented, which the spaces line fits.
export function emptyBlockLine(error: NonNullable<RoundResult['error']>, code: string): string | null {
  if (error.name !== 'IndentationError') return null
  const found = /expected an indented block after (?:function definition|class definition|'(\w+)' statement) on line (\d+)/.exec(error.message)
  if (found === null) return null
  const opener = Number(found[2])
  const after = code.split('\n').slice(opener)
  if (after.some((line) => line.trim() !== '' && !line.trim().startsWith('#'))) return null
  const word = found[1] ?? (error.message.includes('class definition') ? 'class' : 'def')
  return `The ${word} on line ${opener} has nothing inside it yet. Add a line under it, indented 4 spaces.`
}

// Picks a round error's free plain line: the blocker's line, the file clash line for a clash the harness found before the code ran (it has no line, while an exception the player names the same way always has one), the empty block line, or the line for Python's error.
function plainLine(status: RoundResult['status'], error: NonNullable<RoundResult['error']>, code: string): string {
  if (status === 'blocked') return BLOCKED_MESSAGE
  if (error.name === FILE_CLASH_ERROR && error.line === null) return FILE_CLASH_MESSAGE
  return emptyBlockLine(error, code) ?? plainError(error.name, error.line)
}

// Compiles harness.py once for this Pyodide instance and keeps the original builtin exec and dict next to it.
function cacheFor(py: PyodideInterface): HarnessCache {
  let cache = caches.get(py)
  if (!cache) {
    const builtins = py.pyimport('builtins')
    // exec and dict are borrowed from the builtins proxy, so it stays alive with the cache.
    cache = { code: builtins.compile(HARNESS_SOURCE, 'harness.py', 'exec'), exec: builtins.exec, dict: builtins.dict, run: null }
    caches.set(py, cache)
  }
  return cache
}

// Returns the harness's run function, running the compiled harness into a new namespace when there is none yet.
function harnessFor(py: PyodideInterface): PyCallable {
  const cache = cacheFor(py)
  if (!cache.run) {
    const namespace = cache.dict()
    cache.exec(cache.code, namespace)
    cache.run = namespace.get('run') as PyCallable
    namespace.destroy()
  }
  return cache.run
}

// Drops this Pyodide instance's harness namespace, so the next runChallenge loads harness.py fresh and nothing a round changed in it carries over.
export function resetHarness(py: PyodideInterface): void {
  const cache = caches.get(py)
  if (cache?.run) {
    cache.run.destroy()
    cache.run = null
  }
}

// Runs the player's code against the challenge in a fresh Python namespace, inside a fresh scratch folder that is removed afterwards, and returns the round result; the harness itself is reused until resetHarness.
export async function runChallenge(py: PyodideInterface, challenge: Challenge, code: string): Promise<RoundResult> {
  const payload = JSON.stringify({
    code,
    entry: challenge.entry,
    valueTests: challenge.valueTests,
    behaviorChecks: challenge.behaviorChecks,
    blockedMessage: BLOCKED_MESSAGE,
    fileClash: FILE_CLASH_ERROR,
    recursionLimit: PLAYER_RECURSION_LIMIT,
    scratch: SCRATCH,
  })
  const fs = fsOf(py)
  const back = enterScratch(fs)
  let text: string
  try {
    text = harnessFor(py)(payload) as string
  } finally {
    leaveScratch(fs, back)
  }
  const result = JSON.parse(text) as RoundResult
  if (result.error) result.error.plain = plainLine(result.status, result.error, code)
  return result
}
