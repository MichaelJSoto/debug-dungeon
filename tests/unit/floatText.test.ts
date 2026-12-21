/*
 * Programmer: Michael Soto
 * Date: 2026-12-21
 * Version: 1.1
 * Intent: Checks the words and size of the numbers that float up in the arena when someone is hit or heals.
 * Decision: The text and size are worked out in plain functions with no Phaser, so they are checked here without a canvas. Version 1.1 (stage 6, Task 8): a word wider than the arena shrinks just enough to fit between the edge gaps, and a word floated by its middle moves in from an edge only as far as it must.
 */
import { expect, test } from 'vitest'
import { floatFit, floatLeft, floatMiddle, floatSize, hpChange } from '../../src/arena/floatText.ts'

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

// Checks a word wider than the arena shrinks just enough to fit between its edge gaps, and a word that fits keeps its size: on a short phone with the Linter, the arena is about 50 px tall and UnboundLocalError at the smallest readable size is wider than the whole arena.
test('a word wider than the arena shrinks to fit it', () => {
  expect(floatFit(234, 640)).toBe(1)
  expect(floatFit(624, 640)).toBe(1)
  expect(floatFit(791, 640)).toBeCloseTo(624 / 791)
  expect(791 * floatFit(791, 640)).toBeCloseTo(624)
})

// Checks a word floated by its middle stays where it is asked to unless it would cross an edge gap, and then moves in only as far as it must.
test('a word floated by its middle stays inside the arena', () => {
  expect(floatMiddle(340, 234, 640)).toBe(340)
  expect(floatMiddle(340, 600, 640)).toBe(332)
  expect(floatMiddle(150, 300, 640)).toBe(158)
  expect(floatMiddle(340, 624, 640)).toBe(320)
})
