/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.2
 * Intent: The result shape of one typed round, shared by the Node tests, the Web Worker and the screens that show it.
 * Decision: expected and got are display strings made by the harness (Python repr for a value, the lines themselves for printed text), so the screens never format Python values themselves. A behavior row carries its check's why line when the check has one.
 */

/** What happened when the player's code ran against a challenge. */
export interface RoundResult {
  status: 'passed' | 'failed' | 'error' | 'timeout' | 'blocked'
  tests: { label: string; passed: boolean; expected: string; got: string }[]
  behavior: { kind: string; passed: boolean; why?: string }[]
  error?: { name: string; line: number | null; message: string; plain: string }
  stdout: string
}
