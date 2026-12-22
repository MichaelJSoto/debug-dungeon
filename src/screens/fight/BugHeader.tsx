/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.5
 * Intent: The top of the fight screen: the bug's name, its HP in words and as a bar, the turn number, and its next move as an icon with the move written out in full, or a pause icon when a raise will make it skip that move; with the Linter perk, the move after that too.
 * Decision: The bar and the icon are decoration for sighted players; the words beside them carry everything, so nothing depends on color or a picture. The bug's name is the screen's heading, so focus lands on it when the fight opens. The Linter's second move gets its own line with a visible After that: label, so sighted players and screen readers both read it as the later of the two. Version 1.4 (stage 5): icons for floor 3's moves, a pile of plates for Stack, plates sliding off for Topple, and a broken outline for Vanish; the words beside them still carry the meaning. Version 1.5 (stage 6, Task 11): a bug's next move and the Linter's look ahead are drawn through CodeText, so the code in them (if x is not None, print(x)) is set as code and never wraps mid-expression.
 */
import type { Intent } from '../../core/bugs.ts'
import { CodeText } from '../../ui/CodeText.tsx'

// Draws a small line icon for a bug's next move, or a pause sign for a move it will skip.
export function IntentIcon({ kind }: { kind: Intent['kind'] | 'interrupted' }) {
  const paths: Record<Intent['kind'] | 'interrupted', string> = {
    attack: 'M3 17 L7 7 L11 15 L15 5 L19 13 L21 9',
    nullPoint: 'M12 3 a9 9 0 1 0 0.01 0 M5.6 18.4 L18.4 5.6',
    slime: 'M12 3 C8 9 6 12 6 15 a6 6 0 0 0 12 0 C18 12 16 9 12 3 Z',
    rename: 'M9 9 a3 3 0 1 1 4 2.8 C12.2 12.2 12 12.8 12 14 M12 18 v0.5',
    loopHeal: 'M20 12 a8 8 0 1 1 -3 -6.2 M20 4 v4 h-4 M12 9 v6 M9 12 h6',
    shove: 'M10 6 H21 M14 12 H3 M7 8 L3 12 L7 16 M10 18 H21',
    race: 'M3 8 H17 M14 5 L17 8 L14 11 M21 16 H7 M10 13 L7 16 L10 19',
    stack: 'M5 19 H19 M6 15 H18 M7 11 H17 M8 7 H16',
    topple: 'M4 20 H20 M6 16 H17 M9 11 L17 8 M13 5 L20 3',
    vanish: 'M12 4 a8 8 0 0 1 7 4 M20 13 a8 8 0 0 1 -4 6 M11 20 a8 8 0 0 1 -6 -3 M4 11 a8 8 0 0 1 4 -6',
    interrupted: 'M9 5 V19 M15 5 V19',
  }
  return (
    <svg data-icon={kind} className="intent-icon" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
      <path d={paths[kind]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// Draws an HP bar for sighted players; the HP is always also written out beside it.
export function HpBar({ hp, maxHp }: { hp: number; maxHp: number }) {
  const percent = maxHp > 0 ? Math.round((hp / maxHp) * 100) : 0
  return (
    <span className="hp-bar" aria-hidden="true">
      <span className="hp-fill" style={{ width: `${percent}%` }} />
    </span>
  )
}

/** The move after the next one, shown only with the Linter perk: its icon kind and its words. */
export interface AfterMove {
  kind: Intent['kind']
  text: string
}

// Renders the bug's name, HP, the turn and its next move; interrupted swaps the move's icon for a pause sign, and after adds the move that follows it.
export function BugHeader(props: {
  name: string
  hp: number
  maxHp: number
  turn: number
  intent: Intent
  intentText: string
  interrupted?: boolean
  after?: AfterMove
}) {
  return (
    <header className="bug-header">
      <div className="bug-title">
        <h1 tabIndex={-1}>{props.name}</h1>
        <span className="meta">Turn {props.turn}</span>
      </div>
      <p className="hp-line">
        <span>
          HP {props.hp} of {props.maxHp}
        </span>
        <HpBar hp={props.hp} maxHp={props.maxHp} />
      </p>
      <p className="intent">
        <IntentIcon kind={props.interrupted ? 'interrupted' : props.intent.kind} />
        <span className="visually-hidden">Next move: </span>
        <span>
          <CodeText text={props.intentText} />
        </span>
      </p>
      {props.after && (
        <p className="intent intent-after">
          <IntentIcon kind={props.after.kind} />
          <span>
            <span className="intent-label">After that: </span>
            <CodeText text={props.after.text} />
          </span>
        </p>
      )}
    </header>
  )
}
