/*
 * Programmer: Michael Soto
 * Date: 2026-12-22
 * Version: 1.9
 * Intent: The senior dev's sticky notes: one lesson for each tutorial room, a second note for the moth once the first card is played, one for the first look at the map, one for the end of the tutorial, and one for each walk down between floors.
 * Decision: Every note teaches one thing in at most three short lines, in a friendly, dry voice that is on the player's side; the bugs get the jokes and the player never does. Notes are plain data keyed by room id, so the screens only choose which key to show and a test can read every note at once. The between-floors note shows after a beaten boss and after a passed one, so it says floor 1 is behind you, never that it is clean. Version 1.4 (stage 5, Task 7): the walk down to floor 3 has its own note, between-floor-3, in the same shape as floor 2's: where you are, what floor 3's tickets teach and who waits at the end, then one habit to carry down. Like floor 2's, it says floor 2 is behind you, never that it is clean, since a passed Hydra shows it too. Version 1.5 (stage 5, Task 10): tut-duck is the gift note for the tutorial's free Rubber Duck, shown under the first typed room's lesson. It says what the duck is for, where its button shows, that it explains rather than answers, and that the shop sells more, three to a desk. Version 1.6 (stage 5, final fix): the duck's gift note says it quotes the line that broke, or the first test you missed, since a run that only failed a test has no broken line to quote. Version 1.7 (stage 5 leftovers): it also names a missed rule, since a round can fail on a rule alone and the Duck's note explains that rule. Version 1.8 (stage 6, Task 11): the lines that name code mark it with backticks (break, int(), if x is not None, if, elif, else, for i in range(1, 4)), which the notes draw as code; the words are otherwise unchanged. Version 1.9 (stage 7): the first day's rest note is headed by the choice to make, Rest before the boss, since its first line and the screen both give the 30%.
 */

/** One sticky note: the lesson in a few words, then up to three short lines. */
export interface SeniorDevNote {
  lesson: string
  lines: string[]
}

/** Every senior dev note, keyed by the tutorial room it belongs to, plus tut-duck (the free duck's gift note), map-first, run-end-first, between-floors and between-floor-3. */
export const SENIOR_DEV_NOTES: Record<string, SeniorDevNote> = {
  'map-first': {
    lesson: 'The floor map',
    lines: [
      'Welcome to the team. This is the office floor, and each room is a ticket.',
      "Today is one straight hallway. Later floors let you pick your own path.",
    ],
  },
  'tut-moth': {
    lesson: 'Play a card',
    lines: [
      'Your first ticket is a moth in the build.',
      'Tap a card to add its line to your program, then press End turn to run it.',
    ],
  },
  'tut-moth-intent': {
    lesson: "Read the bug's next move",
    lines: [
      "The line under the moth's name is its next move.",
      "Right now it's stuck in a loop, healing every turn. Moths never could resist a loop.",
      'Your `break` card gives that loop a way out.',
    ],
  },
  'tut-t1': {
    lesson: 'Type one line',
    lines: [
      'This room takes typed Python instead of cards. Write it, then press Run code.',
      'Bonus points arrive as text, and text will not add to a number. Wrap it in `int()` first.',
    ],
  },
  'tut-duck': {
    lesson: 'A rubber duck for your desk',
    lines: [
      'Every desk here gets a rubber duck. Explaining a bug to it out loud is half the fix.',
      'When a run fails, press Ask the duck. It quotes the line that broke, or names the first test or rule you missed, and explains it in full.',
      'It explains, it never answers. This one is free, and the shop sells more, three to a desk.',
    ],
  },
  'tut-beetle': {
    lesson: 'Order matters',
    lines: [
      'This beetle aims null pointers. When it does, the first card of your next program does nothing.',
      'Play `if x is not None` first and the null pointer misses. The moth offered you that card.',
    ],
  },
  'tut-t2': {
    lesson: 'if, elif and else',
    lines: [
      'Python checks the `if` first, then each `elif` in order, then `else` when nothing matched.',
      'Only the first true branch runs, so put the smallest limit first.',
    ],
  },
  'tut-t3': {
    lesson: 'for and range',
    lines: [
      '`for i in range(1, 4)` gives 1, 2 and 3.',
      'The end number is one past the last number you get, so to reach 3, stop at 4.',
    ],
  },
  'tut-rest': {
    lesson: 'Rest before the boss',
    lines: [
      'Resting heals 30% of your max HP, rounded down.',
      'The Logic Bomb is in the next room, and it does not wait politely.',
    ],
  },
  boss: {
    lesson: 'One wire at a time',
    lines: [
      'Each of the three wires is its own challenge.',
      'A miss costs HP, but you can try again while you have any left.',
    ],
  },
  'run-end-first': {
    lesson: 'First day done',
    lines: [
      'That was your first day. Every run teaches the next one.',
      'New run starts a real floor, with rooms you pick yourself.',
    ],
  },
  'between-floors': {
    lesson: 'Down to floor 2',
    lines: [
      'Floor 1 is behind you. Floor 2 is older code, and older code has had time to tangle.',
      'Down there the tickets are about lists, functions and errors, and a Hydra made of spaghetti waits at the end.',
      'Same habit as up here: read the next move, then plan your program.',
    ],
  },
  'between-floor-3': {
    lesson: 'Down to floor 3',
    lines: [
      "Floor 2 is behind you. Floor 3 is the basement, where everything nobody cleaned up ends up.",
      'Down here the tickets are about recursion, comprehensions and with blocks, and the Memory Leak waits at the end.',
      'Give every function that calls itself a base case, and close whatever you open.',
    ],
  },
}

/** Which note the moth fight shows: the play-a-card note until a card is played, then the intent note. */
export function mothNoteKey(cardsPlayed: boolean): 'tut-moth' | 'tut-moth-intent' {
  return cardsPlayed ? 'tut-moth-intent' : 'tut-moth'
}
