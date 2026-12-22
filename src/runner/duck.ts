/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.5
 * Intent: The Rubber Duck's note on a failed typed round: the line Python stopped on, a longer hand-written explanation of the error with Python's names and values filled in, the first test that missed, and the known mistake the run's results match.
 * Decision: duckNote is a pure function of the round's result, the player's code, the challenge and the fingerprints, so the typed screen (the only importer, which loads later) works it out from what it already holds and the game flow only counts ducks; none of these words reach the first screen, and the entry check lists the lines below to hold that. The lines are templates with {names} so the entry check can search their fixed words. A known mistake is matched on results only (each test's pass flag, each failing test's got, each behavior check's pass flag and the error's name), never on the code's text, so a differently written version of the same mistake still matches. The closest defined name for a NameError comes from a scan of the player's own code for names it defines (assignments, defs and their parameters, loops, with and except targets, imports, lambdas and :=), with strings and comments taken out first, and is offered only within two edits (never all of a short name) or as a shared start of at least three letters. Nothing here reads the challenge's reference, and the words never point at "this line", so a note with no line number reads the same. Version 1.1 (stage 5 fix round 1): a fingerprint also holds each failing test's got display string, since pass flags alone let two different mistakes (or any wrong printed output) match the same entry and the Duck named a mistake the player hadn't made; a fingerprint shared by more than one wrong answer of a challenge names no mistake at all. Wording fixes: the general line uses only the first line of a custom message, cut at 120 characters with three dots, and never doubles a period; the number line is true for float() too; KeyError no longer assumes a dictionary and reads sensibly with no key; AttributeError picks a or an; ZeroDivisionError names % as well as /; IndentationError calls 4 spaces the usual rather than the rule; SyntaxError and NameError have words for a note with no line that point at no place; a file name holding a single quote is filled in too. Version 1.2 (stage 5, Task 11): a message that already ends in three dots keeps all three, and a cut that lands after a period still ends in exactly three; AttributeError says a value of type X, so a player's own class never reads An Unit; the first sentence above names each failing test's got as part of a fingerprint. Version 1.3 (stage 6, Task 7): the scan also reads the one-line body after the colon of a line that opens a block (if, elif, else, for, while, with, try, except, finally, def, class), so a name set only after else: is offered as the closest name, and nothing in the header before that colon, such as the error name after except, is taken for a defined name; the colon is the first one at bracket depth 0 that isn't part of := or a lambda. A message that ends in the single ellipsis character is treated like one that ends in three dots: no period of the template's own goes after it, and a cut keeps it rather than adding three more dots. Version 1.4 (stage 6, Task 11): the screen audit found the Duck repeating the free note that sits just above it. The TypeError, ValueError and IndexError lines now open with Python's own words and go straight to what to look for, and the ZeroDivisionError and RecursionError lines drop the sentence that said again what the free note says; the advice that is the Duck's own is unchanged. Version 1.5 (stage 6, final review): the NameError later line no longer says the value is set only after the reading code ran, which was wrong for a name set inside an if that didn't run; it now says the setting hadn't run yet when the name was read, because it comes later, sits inside an if, else or loop that didn't run, or lives only inside a different function.
 */
import type { Challenge } from '../challenges/types.ts'
import { TYPED_BUGS } from '../core/bugs.ts'
import { behaviorText } from '../core/typedFight.ts'
import type { RoundResult } from './types.ts'

/** What the Duck says about one failed run, in the order the note shows it; only the parts that apply are there. */
export interface DuckNote {
  /** The player's own line Python stopped on, with its number. */
  quote?: { line: number; code: string }
  /** The longer explanation, with Python's names and values filled in. */
  explain: string
  /** For a run that failed a test without an error: the first test it missed. input is the arguments as Python shows them, or empty for a printed-output round. */
  firstFailure?: { input: string; got: string; expected: string; who: string }
  /** The known mistake's why line, when the run's results match exactly one known wrong answer. */
  knownMistake?: string
}

/** Every challenge's known wrong answers as the results real Pyodide gave them, in wrong answer order, with their why lines; made by scripts/make-fingerprints.ts. */
export type Fingerprints = Record<string, { results: string; why: string }[]>

/**
 * The Duck's hand-written lines. {name}-style parts are filled from Python's message; none of them says "this line", so a
 * note reads the same with or without a line number. Keys with a dot are extra sentences added to the line before them,
 * or a variant of it (.noLine for a note with no line number). The general lines' {error} carries its own end mark.
 */
export const DUCK_LINES: Record<string, string> = {
  SyntaxError:
    "Python reads your whole program before it runs any of it, and it got stuck reading this part. Its own words were: {message}. Look for a colon missing at the end of an if, for, while or def, or a bracket or quote that opens and never closes. The real slip is often just before the spot Python points at, at the end of the line above.",
  'SyntaxError.noLine':
    "Python reads your whole program before it runs any of it, and it got stuck reading it. Its own words were: {message}. Look for a colon missing at the end of an if, for, while or def, or a bracket or quote that opens and never closes. Python didn't say which line, so look over the lines you changed last, and the end of your code, where a bracket left open shows up.",
  IndentationError:
    'Python uses the spaces at the start of each line to tell which lines belong together. Its own words were: {message}. Every line inside a def, if, for, while or with needs more spaces than the line that opens it (4 more spaces is the usual), and lines in the same block need exactly the same spaces. A tab and spaces can look alike and still count as different.',
  NameError:
    "Python reached {name} and had no value for it. A name only gets a value from name = ..., a def, a for loop or a function's own parameters, and that has to happen before any line reads it. The spelling has to match exactly too, capitals included.",
  'NameError.closest': 'The nearest name your code does define is {closest}. Is that the one you meant?',
  'NameError.later':
    "Your code does give {name} a value, but that hadn't run yet when {name} was read: it is set later, inside an if, else or loop that didn't run, or only inside a different function, which code outside that function can't see.",
  UnboundLocalError:
    "Your function gives {name} a value somewhere, so Python treats {name} as the function's own name all through it, and it was read before that value was set. Set it at the top of the function, or pass the value in as a parameter.",
  TypeError:
    "Python's own words were: {message}. They name the kinds of values it got, so find the value that isn't the kind you meant, and where it got that kind. If they count arguments instead, count the values in the call against its def.",
  ValueError:
    "Python's own words were: {message}. Work out what the value really holds when your code uses it, by hand or with a print just before, and handle the odd one before you use it.",
  'ValueError.number':
    "The text {value} can't be turned into a number, so the conversion gave up on it. Text only converts when it is a number written out: int() takes whole numbers like \"12\", and float() also takes a decimal point, like \"1.5\". Check where {value} came from, and skip it or handle it before you convert.",
  IndexError:
    "Python's own words were: {message}. A list of 3 items has positions 0, 1 and 2, so asking for 3 is one past the end. Check the biggest position your code can ask for, and what happens when the list is empty.",
  ZeroDivisionError:
    'Work out which number ended up as 0, often a count or the length of an empty list, and check for zero before you divide with / or //, or take a remainder with %.',
  RecursionError:
    "Python ran out of room for all the calls waiting on each other. Check the base case is there, that it's checked before the call, and that each call moves its value closer to it.",
  KeyError:
    "Your code looked up the key {key}, and the dictionary or set it looked in doesn't hold it. Check the key's spelling and kind (the text '1' and the number 1 are different keys). When a key might be missing, use .get() with a default on a dictionary, or .discard() in place of .remove() on a set.",
  'KeyError.noKey':
    "Your code looked up a key that the dictionary or set it looked in doesn't hold, and Python couldn't show which key. Print the key just before that lookup to see it. When a key might be missing, use .get() with a default on a dictionary, or .discard() in place of .remove() on a set.",
  'KeyError.empty':
    'Your code asked to take an item out of a dictionary or set that was empty. Check that it holds something before you pop from it.',
  AttributeError:
    "{subject} has nothing called {attr}. Check the spelling, then check the value really is the kind you expect, since a method text has may not exist on a list, a number or None.",
  'AttributeError.none':
    'None usually means a function gave nothing back, because it has no return or its return was skipped.',
  FileNotFoundError:
    "Python looked for the file {file} and it isn't there. Check the name letter by letter, and open the path your function was given rather than a name typed into the code.",
  StopIteration:
    'Your code asked next() for another item and there were none left. An iterator hands out each item once. Loop over it with for, which stops by itself, or give next() a default to use when it runs out, like next(items, None).',
  general:
    "Python stopped with {error} When Python stops, the last line of its error says the most: the error's name, then what went wrong. Start there, then look at the line it points to and the values that reached it.",
  'general.noLine':
    "Python stopped with {error} When Python stops, the last line of its error says the most: the error's name, then what went wrong. Start there. Python didn't say which line, so look over the lines you changed last.",
  failedTest:
    "Your code ran to the end without an error, but it gave a different answer than {who} wanted. Here is the first test it missed. Walk that input through your code by hand, one line at a time, and watch where the value goes a different way.",
  failedRule:
    'Every test passed, so the answers are right. What\'s left is the rule "{rule}", which is about how the code is written rather than what it gives back. Read the rule\'s own line in the list, then change how the code gets its answer, not the answer.',
}

/** Python's error names that read their line from another name's. */
const SAME_AS: Record<string, string> = { TabError: 'IndentationError' }

/** Python's keywords and the names they share space with, never offered as a defined name. */
const KEYWORDS = new Set(
  'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '),
)

// Fills each {part} of a template from the values given.
function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole)
}

// Returns the first quoted name in Python's message after a lead-in, such as name 'totl' is not defined, or null.
function quoted(message: string, pattern: RegExp): string | null {
  return pattern.exec(message)?.[1] ?? null
}

// Returns the player's line by its number, without trailing spaces, or null when there is no such line or it is blank.
function playerLine(code: string, line: number | null): string | null {
  if (line === null || line < 1) return null
  const text = code.split('\n')[line - 1]?.replace(/\s+$/, '')
  return text === undefined || text.trim() === '' ? null : text
}

// Replaces every string literal (any quotes, any prefix) and every comment with blanks, so a scan sees only code.
function codeOnly(code: string): string {
  let out = ''
  let i = 0
  while (i < code.length) {
    const ch = code[i]
    if (ch === '#') {
      while (i < code.length && code[i] !== '\n') i++
      continue
    }
    if (ch === '"' || ch === "'") {
      const triple = code.startsWith(ch.repeat(3), i)
      const close = triple ? ch.repeat(3) : ch
      i += close.length
      while (i < code.length && !code.startsWith(close, i) && (triple || code[i] !== '\n')) i += code[i] === '\\' ? 2 : 1
      if (code.startsWith(close, i)) i += close.length
      out += '""'
      continue
    }
    out += ch
    i++
  }
  return out
}

// Returns the names in a piece of code that aren't keywords, an attribute, or followed by a dot, bracket or call.
function plainNames(piece: string): string[] {
  const names: string[] = []
  for (const match of piece.matchAll(/(?<![\w.])([A-Za-z_]\w*)(?!\s*[\w.([§])/g)) {
    if (!KEYWORDS.has(match[1])) names.push(match[1])
  }
  return names
}

// Returns the names a def's or a lambda's parameter list defines, leaving out annotations and defaults.
function parameterNames(params: string): string[] {
  return params
    .split(',')
    .map((part) => /^\s*\**\s*([A-Za-z_]\w*)/.exec(part)?.[1])
    .filter((name): name is string => name !== undefined && !KEYWORDS.has(name))
}

// Returns the targets of a line's assignments: each part before an = (or an augmented one such as +=) at bracket depth 0, never a comparison or a keyword argument.
function assignedNames(line: string): string[] {
  const targets: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if ('([{'.includes(ch)) depth++
    else if (')]}'.includes(ch)) depth--
    else if (ch === '=' && depth === 0 && line[i + 1] !== '=' && !'=<>!:'.includes(line[i - 1] ?? '')) {
      targets.push(line.slice(start, i).replace(/(\/\/|\*\*|>>|<<|[-+*/%@&|^])$/, ''))
      start = i + 1
    }
  }
  return targets.flatMap((target) => {
    const bare = target.split(':')[0]
    let stripped = bare
    for (let n = 0; n < 5; n++) stripped = stripped.replace(/([\w\])])\s*\[[^[\]]*\]/g, '$1§')
    return /^[\w\s,()[\]*.§]+$/.test(stripped) ? plainNames(stripped) : []
  })
}

/** The words that open a block and end their header with a colon, after which a one-line body may follow. */
const BLOCK_OPENERS = /^\s*(?:async\s+)?(if|elif|else|for|while|with|try|except|finally|def|class)\b/

// Returns where a block's one-line body starts: just past the colon that ends its header, at bracket depth 0, skipping := and each lambda's own colon; null for a line that opens no block or has no such colon.
function bodyStart(line: string): number | null {
  if (!BLOCK_OPENERS.test(line)) return null
  let depth = 0
  let lambdas = 0
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if ('([{'.includes(ch)) depth++
    else if (')]}'.includes(ch)) depth--
    else if (depth === 0 && /^lambda\b/.test(line.slice(i)) && !/\w/.test(line[i - 1] ?? '')) lambdas++
    else if (ch === ':' && depth === 0 && line[i + 1] !== '=') {
      if (lambdas === 0) return i + 1
      lambdas--
    }
  }
  return null
}

// Lists every name the player's code defines, in the order they appear, once each: assignments and :=, defs, classes and their parameters, lambda parameters, for targets (comprehensions too), with, except and import names.
export function definedNames(code: string): string[] {
  const text = codeOnly(code)
  const found: [number, string][] = []
  // Records each name a pattern's groups give, at the match's position.
  const add = (pattern: RegExp, names: (m: RegExpExecArray) => string[]) => {
    for (const m of text.matchAll(pattern)) for (const name of names(m)) found.push([m.index, name])
  }
  add(/\bdef\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/g, (m) => [m[1], ...parameterNames(m[2])])
  add(/\bclass\s+([A-Za-z_]\w*)/g, (m) => [m[1]])
  add(/\blambda\b([^:]*):/g, (m) => parameterNames(m[1]))
  add(/\bfor\s+(.+?)\s+in\b/g, (m) => plainNames(m[1]))
  add(/\bas\s+([A-Za-z_]\w*)/g, (m) => [m[1]])
  add(/\bimport[ \t]+([\w., \t]+)/g, (m) => m[1].split(',').filter((part) => !/\sas\s/.test(part)).map((part) => part.trim().split(/[.\s]/)[0]).filter(Boolean))
  add(/([A-Za-z_]\w*)\s*:=/g, (m) => [m[1]])
  let offset = 0
  for (const line of text.split('\n')) {
    const body = bodyStart(line)
    if (body !== null) {
      for (const name of assignedNames(line.slice(body))) found.push([offset + body, name])
    } else if (!/^\s*(def|class|for|while|if|elif|else|try|except|finally|with|return|import|from|lambda)\b/.test(line)) {
      for (const name of assignedNames(line)) found.push([offset, name])
    }
    offset += line.length + 1
  }
  return [...new Set(found.sort((a, b) => a[0] - b[0]).map(([, name]) => name).filter((name) => !KEYWORDS.has(name)))]
}

// Counts the single-letter edits (add, drop or change one letter) that turn one name into the other.
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

// Picks the defined name closest to a missing one: the fewest edits, at most 2 and fewer than the missing name's letters, or else one that starts the other with at least 3 letters; ties go to the first defined. Null when none is close.
export function closestName(missing: string, defined: readonly string[]): string | null {
  let best: { name: string; score: number } | null = null
  for (const name of defined) {
    if (name === missing) continue
    const distance = editDistance(missing, name)
    const close = distance <= 2 && distance < missing.length
    const shorter = Math.min(missing.length, name.length)
    const prefix = shorter >= 3 && (name.startsWith(missing) || missing.startsWith(name))
    if (!close && !prefix) continue
    const score = close ? distance : 3
    if (best === null || score < best.score) best = { name, score }
  }
  return best?.name ?? null
}

// Writes the NameError explanation: the missing name, then the nearest defined name, or a note that the name is defined but too late or elsewhere.
function nameErrorWords(message: string, code: string): string {
  const name = quoted(message, /name '([^']+)' is not defined/)
  const head = fill(DUCK_LINES.NameError, { name: name ?? 'a name' })
  if (name === null) return head
  const defined = definedNames(code)
  if (defined.includes(name)) return `${head} ${fill(DUCK_LINES['NameError.later'], { name })}`
  const closest = closestName(name, defined)
  return closest === null ? head : `${head} ${fill(DUCK_LINES['NameError.closest'], { closest })}`
}

// Writes the AttributeError explanation from Python's message, naming the type as a value of type X so no a or an is guessed from a class name's first letter, and adding the None sentence when the value was None.
function attributeWords(message: string): string {
  const match = /'(\w+)' object has no attribute '(\w+)'/.exec(message)
  const kind = match?.[1]
  const subject = kind === undefined ? 'This value' : kind === 'NoneType' ? 'None' : `A value of type ${kind}`
  const attr = match?.[2] ?? quoted(message, /attribute '(\w+)'/) ?? 'that name'
  const words = fill(DUCK_LINES.AttributeError, { subject, attr })
  return match?.[1] === 'NoneType' ? `${words} ${DUCK_LINES['AttributeError.none']}` : words
}

/** The most of a message the Duck quotes, in characters, before it cuts the rest to three dots. */
const MESSAGE_CAP = 120

/** What the harness reports when a player's exception message can't be made (harness.py's NO_MESSAGE). */
const NO_MESSAGE = "<a message that can't be shown>"

// Returns a message's first non-blank line without a lone trailing period, cut to MESSAGE_CAP characters with three dots; empty when there is none. A line that already trails off keeps its three dots, and a cut never shows more than three.
function firstLine(message: string): string {
  const line = message.split('\n').find((part) => part.trim() !== '')?.trim() ?? ''
  const more = message.trim() !== line
  const text = line.replace(/(^|[^.])\.$/, '$1')
  if (text.length > MESSAGE_CAP) return trailOff(text.slice(0, MESSAGE_CAP))
  return more && text !== '' ? trailOff(text) : text
}

// Ends a cut piece of a message with exactly three dots, dropping the spaces and dots it already ends with; a piece that ends in the single ellipsis character already trails off and keeps it.
function trailOff(text: string): string {
  const bare = text.replace(/[\s.]+$/, '')
  return bare.endsWith('\u2026') ? bare : `${bare}...`
}

// Writes Python's own message as a sentence part, or plain words when it gave none.
function said(message: string): string {
  const text = firstLine(message)
  return text === '' ? 'nothing more than the error\'s name' : text
}

// Drops a period the template adds after a filled part that already ends in ?, ! or an ellipsis (three dots or the single character), so a sentence never ends twice.
function tidy(words: string): string {
  return words.replace(/(\?|!|\.\.\.|\u2026)\./g, '$1')
}

// Writes the KeyError explanation: the key when Python showed one, or words for an empty dictionary or set, or for a key it couldn't show.
function keyErrorWords(message: string): string {
  const key = message.trim()
  if (key === '' || key === NO_MESSAGE) return DUCK_LINES['KeyError.noKey']
  if (/^'(pop from an empty set|popitem\(\): dictionary is empty)'$/.test(key)) return DUCK_LINES['KeyError.empty']
  return fill(DUCK_LINES.KeyError, { key: firstLine(key) })
}

// Writes the hand-written explanation for one error, filling in Python's names and values; any error without its own line gets the general one.
function errorWords(error: NonNullable<RoundResult['error']>, code: string, hasLine: boolean): string {
  const name = SAME_AS[error.name] ?? error.name
  const message = error.message
  switch (name) {
    case 'NameError':
      return nameErrorWords(message, code)
    case 'UnboundLocalError':
      return fill(DUCK_LINES.UnboundLocalError, { name: quoted(message, /local variable '([^']+)'/) ?? 'that name' })
    case 'ValueError': {
      const value = /(?:invalid literal for \w+\(\) with base \d+|could not convert string to float): (.+)$/.exec(message)?.[1]
      return value === undefined ? tidy(fill(DUCK_LINES.ValueError, { message: said(message) })) : fill(DUCK_LINES['ValueError.number'], { value })
    }
    case 'KeyError':
      return keyErrorWords(message)
    case 'AttributeError':
      return attributeWords(message)
    case 'FileNotFoundError':
      return fill(DUCK_LINES.FileNotFoundError, { file: /: ((['"]).*\2)$/.exec(message)?.[1] ?? 'it asked for' })
    case 'SyntaxError':
      return tidy(fill(DUCK_LINES[hasLine ? 'SyntaxError' : 'SyntaxError.noLine'], { message: said(message) }))
    case 'IndentationError':
    case 'TypeError':
    case 'IndexError':
      return tidy(fill(DUCK_LINES[name], { message: said(message) }))
    case 'ZeroDivisionError':
    case 'RecursionError':
    case 'StopIteration':
      return DUCK_LINES[name]
    default: {
      const text = message.trim() === NO_MESSAGE ? '' : firstLine(message)
      const shown = text === '' ? error.name : `${error.name}: ${text}`
      return fill(DUCK_LINES[hasLine ? 'general' : 'general.noLine'], { error: /[.?!\u2026]$/.test(shown) ? shown : `${shown}.` })
    }
  }
}

// Says who poses a challenge, as the Duck names them: the bug's name, or the senior dev in the tutorial.
function whoFor(challenge: Challenge): string {
  const bug = TYPED_BUGS[challenge.bug as keyof typeof TYPED_BUGS]
  return bug === undefined ? 'the senior dev' : `the ${bug.name}`
}

// Returns a function test's arguments from its label, such as loud_parts(['arm']) giving ['arm'], or empty for a printed-output round or a missing function.
function inputOf(label: string, challenge: Challenge): string {
  const entry = challenge.entry
  if (entry.kind !== 'function' || !label.startsWith(`${entry.name}(`) || !label.endsWith(')')) return ''
  return label.slice(entry.name.length + 1, -1)
}

// Makes a run's fingerprint from its results alone, never its code: each test's pass flag (1 or 0), what each failing test got as the harness shows it, each behavior check's pass flag and the error's name, if any.
export function fingerprintOf(result: RoundResult): string {
  const flags = (rows: { passed: boolean }[]) => rows.map((row) => (row.passed ? '1' : '0')).join('')
  const got = JSON.stringify(result.tests.filter((row) => !row.passed).map((row) => row.got))
  return `tests:${flags(result.tests)} got:${got} behavior:${flags(result.behavior)} error:${result.error?.name ?? ''}`
}

// Writes the Duck's note on a failed run, or null for a pass, a timeout or a blocked import, which have their own words.
export function duckNote(result: RoundResult, code: string, challenge: Challenge, fingerprints: Fingerprints): DuckNote | null {
  if (result.status !== 'failed' && result.status !== 'error') return null
  const note: DuckNote = { explain: '' }
  const error = result.status === 'error' ? result.error : undefined
  if (error !== undefined) {
    const line = playerLine(code, error.line)
    if (line !== null) note.quote = { line: error.line!, code: line }
    note.explain = errorWords(error, code, line !== null)
  } else {
    const missed = result.tests.find((t) => !t.passed)
    const rule = result.behavior.find((b) => !b.passed)
    if (missed !== undefined) {
      note.explain = fill(DUCK_LINES.failedTest, { who: whoFor(challenge) })
      note.firstFailure = { input: inputOf(missed.label, challenge), got: missed.got, expected: missed.expected, who: whoFor(challenge) }
    } else if (rule !== undefined) {
      note.explain = fill(DUCK_LINES.failedRule, { rule: behaviorText(rule, challenge) })
    } else {
      note.explain = fill(DUCK_LINES.failedTest, { who: whoFor(challenge) })
    }
  }
  const print = fingerprintOf(result)
  const known = (fingerprints[challenge.id] ?? []).filter((entry) => entry.results === print)
  if (known.length === 1) note.knownMistake = known[0].why
  return note
}
