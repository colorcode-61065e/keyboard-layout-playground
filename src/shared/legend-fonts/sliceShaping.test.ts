/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as hb from 'harfbuzzjs'
import woff2 from 'wawoff2'
import { codepointsOf, legendFontFilesFor, legendFontSliceSet } from './slices'
import type { LegendFontPresetId } from './registry'

type Font = InstanceType<typeof hb.Font>
const openFont = async (path: string): Promise<Font> => {
  const ttf: Uint8Array = await woff2.decompress(readFileSync(path))
  return new hb.Font(new hb.Face(new hb.Blob(ttf.buffer.slice(ttf.byteOffset, ttf.byteOffset + ttf.byteLength) as ArrayBuffer)))
}
/** The glyph positions harfbuzz gives `text` in `font` for `language`, as a browser shapes a run of it. */
function positions(font: Font, text: string, language: string): string {
  const buffer = new hb.Buffer()
  buffer.addText(text)
  buffer.guessSegmentProperties()
  buffer.setLanguage(language)
  hb.shape(font, buffer)
  return buffer.getGlyphInfosAndPositions().map(glyph => [glyph.cluster, glyph.xAdvance, glyph.xOffset, glyph.yOffset].join(',')).join(' ')
}

describe('the slices shape text as the whole font does', () => {
  it.each([
    ['starlight', 'hakkou-mincho-600', ['Tab', 'Ctrl', 'Fn', 'Esc', 'Shift', 'AVATAR Wolf', 'かな', '漢', '鷗']],
    ['electric', '851-gochikakutto-400', ['Tab', 'Ctrl', 'Fn', 'Esc', 'かな', '漢']],
  ] as const)('%s: the same glyph positions in Japanese and in English', async (id: LegendFontPresetId, font, texts) => {
    const whole = await openFont(`fonts-src/legend/${font}.woff2`)
    const set = (await legendFontSliceSet(id))!
    for (const text of texts) {
      const { files } = legendFontFilesFor(set, codepointsOf(text))
      expect(files, text).toHaveLength(1)
      const slice = await openFont('public' + files[0].url)
      // The page is Japanese in a Japanese locale (lang="ja"), English otherwise.
      for (const language of ['ja', 'en']) expect(positions(slice, text, language), `${text} (${language})`).toBe(positions(whole, text, language))
    }
  })

  it('keeps 白光明朝\'s Japanese language system, which has no kerning, in its Latin slice', async () => {
    const whole = await openFont('fonts-src/legend/hakkou-mincho-600.woff2')
    // The original kerns "Ta" in English but not in Japanese: its Japanese LangSys lacks kern.
    expect(positions(whole, 'Ta', 'ja')).not.toBe(positions(whole, 'Ta', 'en'))
    const set = (await legendFontSliceSet('starlight'))!
    const latin = await openFont('public' + legendFontFilesFor(set, codepointsOf('Ta')).files[0].url)
    expect(positions(latin, 'Ta', 'ja')).toBe(positions(whole, 'Ta', 'ja'))
    const readme = readFileSync('public/fonts/legend/hakkou-mincho-600/README.txt', 'utf8')
    expect(readme).toMatch(/Language systems: in \d+ of the files/)
  })
})

/** The glyphs of `text`, set as LITERAL_TEXT is (font-variant-ligatures: none) or with the font's ligatures. */
function glyphs(font: Font, text: string, ligatures: boolean) {
  const buffer = new hb.Buffer()
  buffer.addText(text)
  buffer.guessSegmentProperties()
  hb.shape(font, buffer, ligatures ? undefined : ['liga', 'clig', 'dlig', 'hlig', 'calt'].map(tag => hb.Feature.fromString(tag + '=0')!))
  return buffer.getGlyphInfosAndPositions().map(glyph => ({ empty: font.glyphToPath(glyph.codepoint) === '', width: glyph.xAdvance! }))
}

describe('no letter is lost in the files the app loads', () => {
  const JOINED = ['ff', 'fi', 'fl', 'ffi', 'ffl', 'Office', 'shuffle', 'Modifiers']

  it.each(['neutral', 'modern', 'kawaii', 'gothic', 'starlight', 'pixel', 'electric'] as const)('%s: each character has its own glyph without ligatures', async id => {
    const { files } = legendFontFilesFor((await legendFontSliceSet(id))!, codepointsOf(JOINED.join('')))
    expect(files).toHaveLength(1)
    const latin = await openFont((files[0].url.startsWith('/fonts/') ? 'public' : '.') + files[0].url.replace(/\?.*$/, ''))
    const single = (character: string) => glyphs(latin, character, false)[0].width
    for (const text of JOINED) {
      const drawn = glyphs(latin, text, false)
      expect(drawn.map(glyph => glyph.empty), text).toEqual(Array.from(text, () => false))
      // As wide as its characters (widths.ts), but for the kerning: 5.2 % for fi in Starlight.
      const width = Array.from(text).reduce((sum, character) => sum + single(character), 0)
      expect(Math.abs(drawn.reduce((sum, glyph) => sum + glyph.width, 0) / width - 1), text).toBeLessThan(.08)
    }
  })

  it('Pixel needs that: the ligatures of the font itself are empty, not only those of the slices', async () => {
    const latin = legendFontFilesFor((await legendFontSliceSet('pixel'))!, codepointsOf('fil')).files[0]
    for (const path of ['fonts-src/legend/bestten-crt-700.woff2', 'public' + latin.url]) {
      const font = await openFont(path)
      for (const text of ['ff', 'fi', 'fl', 'ffi', 'ffl']) expect(glyphs(font, text, true), text).toEqual([{ empty: true, width: 500 }])
    }
  })
})
