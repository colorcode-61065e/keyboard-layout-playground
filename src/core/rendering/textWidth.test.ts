import { expect, it } from 'vitest'
import { estimateTextWidthEm } from './textWidth'

const widths = { ascii: Array.from({ length: 95 }, (_, index) => index), alphabet: 200, kana: 300, wide: 400 }

it('adds up the widths of the characters, by their kind', () => {
  expect(estimateTextWidthEm('', widths)).toBe(0)
  expect(estimateTextWidthEm(' !~', widths)).toBeCloseTo((0 + 1 + 94) / 100, 12)
  expect(estimateTextWidthEm('Жω', widths)).toBe(4)
  expect(estimateTextWidthEm('あア', widths)).toBe(6)
  expect(estimateTextWidthEm('ｱﾞ', widths)).toBe(4)
  expect(estimateTextWidthEm('漢♡', widths)).toBe(8)
  expect(estimateTextWidthEm('–', widths)).toBe(2)
  // No Legend Font has hangul: a font of the system draws it.
  expect(estimateTextWidthEm('한', widths)).toBe(1)
})

it('gives an accented letter the width of its letter, however it is written', () => {
  const e = estimateTextWidthEm('e', widths)
  expect(estimateTextWidthEm('\u00e9', widths)).toBe(e)
  expect(estimateTextWidthEm('e\u0301', widths)).toBe(e)
})

it('counts an emoji made of several as one', () => {
  const one = estimateTextWidthEm('👩', widths)
  expect(one).toBeGreaterThan(1)
  expect(estimateTextWidthEm('👩‍👩‍👧', widths)).toBe(one)
  expect(estimateTextWidthEm('👍🏽', widths)).toBe(one)
})
