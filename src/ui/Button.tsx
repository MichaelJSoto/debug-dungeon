/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.1
 * Intent: The game's one button, in three weights: accent for the single thing to press next, plain for other actions, quiet for a side path that reads like a link.
 * Decision: It is always a real button element at least 44 by 44 CSS px, so keyboard, mouse, touch and screen readers all get the same control; the weight is a data attribute so tests and styles can check that each screen has one accent. While a note owns the accent (the new version note's Reload), AccentContext turns every other accent button into a plain one, so the screen still has one loud button.
 */
import { createContext, useContext } from 'react'
import type { ComponentProps } from 'react'

/** How loud a button is. */
export type ButtonVariant = 'accent' | 'plain' | 'quiet'

/** False while a note owns the screen's accent; accent buttons below it show as plain. */
export const AccentContext = createContext(true)

/** A native button (ref included) plus its weight. */
export interface ButtonProps extends ComponentProps<'button'> {
  variant: ButtonVariant
}

// Renders a button of the given weight; type defaults to button so it never submits a form by accident.
export function Button({ variant, className, type = 'button', ...rest }: ButtonProps) {
  const accentFree = useContext(AccentContext)
  const weight = variant === 'accent' && !accentFree ? 'plain' : variant
  return <button {...rest} type={type} data-variant={weight} className={['btn', `btn-${weight}`, className].filter(Boolean).join(' ')} />
}
