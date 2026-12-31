/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import * as hb from 'harfbuzzjs'
import woff2 from 'wawoff2'
import { LEGEND_FONT_WIDTHS } from './widths'

const FILES = { neutral: 'noto-sans-jp-400', modern: 'm-plus-1p-400', kawaii: 'nikumaru-font-800', gothic: 'kurobara-cinderella-400', starlight: 'hakkou-mincho-600',
  pixel: 'bestten-crt-700', electric: '851-gochikakutto-400' } as const

it.each(Object.entries(FILES) as [keyof typeof FILES, string][])('%s: the widths are those of the font', async (id, name) => {
  const ttf: Uint8Array = await woff2.decompress(readFileSync(`fonts-src/legend/${name}.woff2`))
  const face = new hb.Face(new hb.Blob(ttf.buffer.slice(ttf.byteOffset, ttf.byteOffset + ttf.byteLength) as ArrayBuffer)), font = new hb.Font(face)
  const width = (text: string) => {
    const buffer = new hb.Buffer()
    buffer.addText(text)
    buffer.guessSegmentProperties()
    hb.shape(font, buffer)
    return buffer.getGlyphInfosAndPositions().reduce((sum, glyph) => sum + glyph.xAdvance!, 0) / face.upem * 100
  }
  const average = (text: string) => Array.from(text).reduce((sum, character) => sum + width(character), 0) / Array.from(text).length
  const { ascii, alphabet, kana, wide } = LEGEND_FONT_WIDTHS[id]!
  expect(ascii).toEqual(Array.from({ length: 95 }, (_, index) => Math.round(width(String.fromCharCode(0x20 + index)))))
  expect(Math.abs(average('漢字右手修飾数段') - wide)).toBeLessThan(1)
  const letters = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => String.fromCharCode(from + index)).join('')
  expect(Math.abs(average(letters(0x3041, 0x3093) + letters(0x30a1, 0x30f6)) - kana)).toBeLessThan(3)
  expect(Math.abs(average(letters(0x410, 0x44f)) - alphabet)).toBeLessThan(6)
}, 60_000)
