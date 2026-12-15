/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: Checks the words and size of the numbers that float up in the arena when someone is hit or heals.
 * Decision: The text and size are worked out in plain functions with no Phaser, so they are checked here without a canvas.
 */
import { expect, test } from 'vitest'
import { floatLeft, floatSize, hpChange } from '../../src/arena/floatText.ts'

// Checks a hit reads as HP lost and a heal as HP gained, so neither can be taken for "times 3".
test('a hit reads as HP lost and a heal as HP gained', () => {
  expect(hpChange(-3)).toBe('\u22123 HP')
  expect(hpChange(2)).toBe('+2 HP')
})

// Checks the text keeps its normal size in a full size arena and grows in a shrunken one, so it is at least 16 px tall on the page.
test('floating text stays readable when the arena is small', () => {
  expect(floatSize(1)).toBe(34)
  expect(floatSize(0.5)).toBe(34)
  expect(floatSize(2)).toBe(34)
  expect(floatSize(360 / 108)).toBe(53)
})

// Checks text starts where it is asked to, and moves left only as far as it must to stay inside the arena.
test('floating text stays inside the arena', () => {
  expect(floatLeft(480, 110, 640)).toBe(480)
  expect(floatLeft(480, 172, 640)).toBe(460)
})
