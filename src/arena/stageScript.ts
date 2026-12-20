/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.6
 * Intent: Turns one turn's fight log into the playback steps the arena animates and the live region reads aloud, including a raise that stops the program and the bug turn it skips, floor 3's plates, Topple and Vanish misses, and a with block's end.
 * Decision: A pure function, so the playback is tested without a canvas. Each step says in plain words what happened, so a player who cannot see the arena gets the same story. The first 12 steps take 200 ms and later ones 80 ms, so a long program still plays back in a few seconds; reduced motion keeps the same timing and the arena swaps movement for fades. The cards a raise kept from running become one step, not one each, so the player hears once that the rest never ran. Version 1.3 (stage 5): a plate step says how many plates the player now carries, a Topple says its total (the hit itself follows as its own step, or a block), and a print that missed under Vanish lights its line, or the strike() line when strike() saved it, and reads the engine's reason. Version 1.4 (stage 5, Task 6): a Topple says how many plates fall and what each one hits for, since each plate is now its own hit and the hits and blocks follow as their own steps; a block says shield, because a with block's upgrade shields as well as try; and a with block's end lights its line (or the strike() line when strike() saved it, as a miss does) and says how many plates it cleared and any hits it will block. Version 1.5 (stage 5, Task 7): a print that misses under Vanish over and over in a loop reads the reason once: each repeat (its line lit again, then the same miss) folds into the first missed step, which then says how many times that print missed, the way a raise's unreached cards fold into one step; a print on another line that misses for a reason already read only says that its line missed too. Version 1.6 (stage 5, Task 11): a local x read before strike() sets it says UnboundLocalError, as Python does, in place of print(x) doing nothing, and a print that misses twice in a loop says both times.
 */
import type { FightEvent } from '../core/fight.ts'
import type { ProgramLine } from '../core/program.ts'
import type { StageStep, StageStepBody } from './types.ts'

/** How long each of the first steps takes. */
const STEP_MS = 200
/** How long each step after the first few takes, so long turns stay short. */
const QUICK_STEP_MS = 80
/** How many steps play at the full length before they speed up. */
const FULL_STEPS = 12
/** What the live region says when strike() reads its own x before setting it, in Python's words for it. */
const LOCAL_X_SENTENCE = 'UnboundLocalError: strike() sets its own x later on, so x has no value yet when this line reads it.'

// Builds the playback steps for a turn's events, given the program panel lines and the bug's name.
export function stageScript(
  events: readonly FightEvent[],
  lines: readonly ProgramLine[],
  bugName: string,
  opts: { reducedMotion: boolean },
): StageStep[] {
  // Reduced motion changes how the arena draws a step, not when it happens, so timing ignores it.
  void opts.reducedMotion
  let current: number | null = null
  const steps: StageStep[] = []
  /** Each folded missed step's own words and how many times its print has missed, so a print that misses again in a loop folds into its first step. */
  const misses = new Map<StageStep, { said: string; times: number }>()
  const saidReasons = new Set<string>()
  for (const event of events) {
    const last = steps[steps.length - 1]
    if (event.kind === 'unreached' && last?.kind === 'unreached') {
      const line = lineOf(lines, event.cardUid)
      if (line !== null) last.lines.push(line)
      continue
    }
    const body = toBody(event, lines, current)
    if (body.kind === 'missed') {
      const again = repeatedMiss(steps, body)
      if (again !== null) {
        steps.pop()
        const fold = misses.get(again) ?? { said: again.say, times: 1 }
        fold.times += 1
        misses.set(again, fold)
        again.say = `${fold.said} That print missed ${fold.times === 2 ? 'both' : `all ${fold.times}`} times.`
        continue
      }
    }
    if (body.kind === 'highlight') current = body.line
    let say = sentence(body, lines, current, bugName)
    if (body.kind === 'missed') {
      if (saidReasons.has(body.reason)) say = `${codeOn(lines, body.line) ?? 'This print'} missed too.`
      saidReasons.add(body.reason)
    }
    steps.push({ ...body, ms: steps.length < FULL_STEPS ? STEP_MS : QUICK_STEP_MS, say })
  }
  return steps
}

// Finds the missed step a new miss repeats: the step before last, when the last step only lit the same line again, so a looped print missing over and over is one step.
function repeatedMiss(steps: readonly StageStep[], body: Extract<StageStepBody, { kind: 'missed' }>): StageStep | null {
  const last = steps[steps.length - 1]
  const before = steps[steps.length - 2]
  if (last?.kind !== 'highlight' || last.line !== body.line) return null
  if (before?.kind !== 'missed' || before.line !== body.line || before.reason !== body.reason) return null
  return before
}

// Maps one fight event to what the arena shows; a card event finds its line, a NameError uses the line that was running.
function toBody(event: FightEvent, lines: readonly ProgramLine[], current: number | null): StageStepBody {
  switch (event.kind) {
    case 'ran':
      return { kind: 'highlight', line: lineOf(lines, event.cardUid) ?? current ?? 0 }
    case 'damage':
      return event.target === 'bug' ? { kind: 'hitBug', amount: event.amount } : { kind: 'hitPlayer', amount: event.amount }
    case 'heal':
      return { kind: 'healBug', amount: event.amount }
    case 'fizzle':
      return { kind: 'fizzle', line: lineOf(lines, event.cardUid), reason: event.reason }
    case 'nameError':
      return event.local ? { kind: 'nameError', line: current, local: true } : { kind: 'nameError', line: current }
    case 'gnaw':
      return { kind: 'gnaw', removed: event.removed }
    case 'unreached': {
      const line = lineOf(lines, event.cardUid)
      return { kind: 'unreached', lines: line === null ? [] : [line] }
    }
    case 'plate':
      return { kind: 'plate', plates: event.plates }
    case 'topple':
      return { kind: 'topple', plates: event.plates, perPlate: event.perPlate }
    case 'missed':
      return { kind: 'missed', line: lineOf(lines, event.cardUid) ?? current, reason: event.reason }
    case 'closed':
      return { kind: 'closed', line: lineOf(lines, event.cardUid) ?? current, plates: event.plates, shield: event.shield }
    case 'interrupted':
    case 'blocked':
    case 'bugTurn':
    case 'squashed':
    case 'loopBroken':
      return { kind: event.kind }
  }
}

// Returns the index of the first panel line a card wrote, or null when no line belongs to it.
function lineOf(lines: readonly ProgramLine[], cardUid: string): number | null {
  const index = lines.findIndex((l) => l.cardUid === cardUid)
  return index === -1 ? null : index
}

// Returns the code on a line without its indent or a header's colon, or null when there is no such line.
function codeOn(lines: readonly ProgramLine[], line: number | null): string | null {
  if (line === null || !lines[line]) return null
  return lines[line].text.trim().replace(/:$/, '')
}

// Writes the plain sentence the live region reads for a step.
function sentence(body: StageStepBody, lines: readonly ProgramLine[], current: number | null, bug: string): string {
  const code = codeOn(lines, current)
  switch (body.kind) {
    case 'highlight':
      return `Running ${codeOn(lines, body.line) ?? 'the next line'}.`
    case 'hitBug':
      return code ? `${code} hits the ${bug} for ${body.amount}.` : `The ${bug} takes ${body.amount} damage.`
    case 'hitPlayer':
      return `The ${bug} hits you for ${body.amount}.`
    case 'healBug':
      return `The ${bug} heals ${body.amount}.`
    case 'blocked':
      return 'Your shield catches the hit.'
    case 'fizzle':
      return body.reason
    case 'bugTurn':
      return `The ${bug}'s turn.`
    case 'squashed':
      return `squash() flattens the ${bug}.`
    case 'loopBroken':
      return `break stops the ${bug}'s loop.`
    case 'nameError':
      return body.local ? LOCAL_X_SENTENCE : 'NameError: x is not defined, so print(x) does nothing.'
    case 'interrupted':
      return `Interrupted: the ${bug} skips this move.`
    case 'unreached':
      return 'raise KeyboardInterrupt stopped the program, so the rest never ran.'
    case 'gnaw':
      return body.removed > 0 ? `Gnaw: the ${bug} chew through ${body.removed} shield.` : 'Gnaw: you had no shield left to chew.'
    case 'plate':
      return `The ${bug} stacks a plate on you. You carry ${body.plates} ${body.plates === 1 ? 'plate' : 'plates'}.`
    case 'topple':
      if (body.plates === 0) return 'Topple: you carry no plates, so nothing falls.'
      return body.plates === 1 ? `Your 1 plate topples and hits for ${body.perPlate}.` : `Your ${body.plates} plates topple, and each one hits for ${body.perPlate}.`
    case 'missed':
      return body.reason
    case 'closed':
      return closedSentence(body.plates, body.shield)
  }
}

// Writes what a with block's end did: the plates it cleared, or that there were none, and the hits its upgrade will block.
function closedSentence(plates: number, shield: number): string {
  const cleared = plates > 0 ? `The with block ends and clears your ${plates} ${plates === 1 ? 'plate' : 'plates'}.` : 'The with block ends. You carried no plates, so there was nothing to clear.'
  return shield > 0 ? `${cleared} It blocks the next ${shield} ${shield === 1 ? 'hit' : 'hits'}.` : cleared
}
