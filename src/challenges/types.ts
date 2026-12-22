/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.8
 * Intent: The language-neutral shape of a typed challenge: what the player is asked, how an answer is tested, and the hints and wrong answers that go with it.
 * Decision: Types say nothing about Python; each language's runner decides how to call an entry and how to check a behavior, so later languages reuse this format unchanged. A behavior check may carry its own why line, which the runner echoes into its result row so the screen can say why a failed rule matters. Version 1.3 (stage 5): a value test may carry files, name to text, that the runner writes into the round's scratch folder (the working folder) just before that test, so args can name a file by its name. Version 1.4 (stage 5 fix round 1): the files comment says that a printed-output challenge writes every test's files before its one program run, so its tests' file names must not clash. Version 1.5 (stage 5): three tier 7 rules join the checks: usesRecursion (the named function calls itself), usesComprehension (any comprehension or generator expression) and usesWith (any with statement). Version 1.6 (stage 5 fix round 1): usesWith passes any with statement, including one around a file opened earlier, since that with still closes it. Version 1.7 (stage 5 leftovers): usesRecursion passes when the named function leads back to itself through calls, directly or through the player's other top-level functions, so recursion through a helper counts; a nested def or lambda body still doesn't. Version 1.8 (stage 6, Task 6): usesComprehension may name a function, and then passes only on a comprehension in that function or in the player's own top-level functions it reaches through calls, the same reach the recursion rule uses, so a comprehension in code the answer never runs no longer counts; with no name it still passes any comprehension. A printed-output challenge's tests may not share a file name at all, and the runner stops a round whose tests need two different files with the same name instead of letting the later one win.
 */

/**
 * One value test: call the entry with these args and compare to expected, or run the program and compare its printed output.
 * files, name to text, are written into the round's working folder before the test runs. A function challenge writes each test's files just before that test; a printed-output challenge runs the program once, so every test's files are written before that one run, and no two of its tests may name the same file (the shape tests check this). If two still need different files with the same name, the runner stops the round with a file clash error rather than let the later file win.
 */
export type ValueTest = ({ args: unknown[]; expected: unknown } | { stdout: string }) & { files?: Record<string, string> }

/** A rule about how the answer is written, checked per language by walking the code: callsFunction asks that caller's own body uses callee, usesRecursion that name leads back to itself through calls, directly or through the player's other top-level functions, and usesComprehension with a name that name or a top-level function it reaches builds a comprehension (with no name, any comprehension counts). Any rule may carry a why line shown under it when it fails. */
export type BehaviorCheck =
  | { kind: 'usesLoop'; why?: string }
  | { kind: 'usesIf'; why?: string }
  | { kind: 'noLibraryCall'; name: string; why?: string }
  | { kind: 'usesTry'; why?: string }
  | { kind: 'noGlobal'; why?: string }
  | { kind: 'callsFunction'; caller: string; callee: string; why?: string }
  | { kind: 'usesRecursion'; name: string; why?: string }
  | { kind: 'usesComprehension'; name?: string; why?: string }
  | { kind: 'usesWith'; why?: string }

/** Where the runner looks for the answer: a named function to call, or the whole program's printed output. */
export type ChallengeEntry = { kind: 'function'; name: string } | { kind: 'stdout' }

/** A plausible mistake that must fail, with a plain-words line telling the player what went wrong. */
export interface WrongAnswer {
  code: string
  why: string
}

/** One typed round: the prompt, its tests, a working reference, known wrong answers, hints, and the damage a failed test costs. */
export interface Challenge {
  id: string
  tier: number
  /** The id of who poses the challenge: a bug id, or a speaker id such as the senior dev in the tutorial. */
  bug: string
  prompt: string
  entry: ChallengeEntry
  valueTests: ValueTest[]
  behaviorChecks: BehaviorCheck[]
  reference: string
  wrongAnswers: WrongAnswer[]
  hints: { syntax: string; full: string }
  damageOnFail: number
}
