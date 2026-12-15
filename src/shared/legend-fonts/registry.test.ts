/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_LEGEND_FONT_PRESET, LEGEND_FONT_FACE_CSS, LEGEND_FONT_PRESETS, legendFontExternalRenderSpec,
  legendFontRenderSpec, resolveLegendFontPreset, resolveNeoRetroFontDeployment } from './registry'

describe('Legend font registry', () => {
  const assets = ['noto-sans-jp-400', 'm-plus-1p-400', 'nikumaru-font-800',
    'kurobara-cinderella-400', 'hakkou-mincho-600', 'bestten-crt-700', 'kaisotai-next-up-b-600', '851-gochikakutto-400']
  it('defines exactly the eight ordered, unique adopted v1 presets and audited assets/weights/licenses', () => {
    expect(LEGEND_FONT_PRESETS.map(font => font.id)).toEqual(['neutral', 'modern', 'kawaii', 'gothic', 'starlight', 'pixel', 'neo-retro', 'electric'])
    expect(new Set(LEGEND_FONT_PRESETS.map(font => font.id)).size).toBe(8)
    const weights = [400, 400, 800, 400, 600, 700, 600, 400]
    const licenses = ['OFL-1.1', 'OFL-1.1', 'MPLUS', 'MODI-MPLUS', 'OFL-1.1', 'MPLUS', 'MOJI-WAKU-TERMS', '851-TERMS']
    const sliced = ['neutral', 'modern', 'kawaii', 'gothic', 'starlight', 'pixel', 'electric']
    LEGEND_FONT_PRESETS.forEach((font, i) => {
      const licenseFile = assets[i].replace(/-(400|600|700|800)$/, '') + (licenses[i] === 'OFL-1.1' ? '-OFL.txt' : '-SOURCE.txt')
      expect(font.delivery).toBe(sliced.includes(font.id) ? 'slices' : 'whole')
      expect(font.fontWeight).toBe(weights[i])
      expect(font.fontStyle).toBe('normal')
      expect(font.license).toBe(licenses[i])
      if (font.delivery === 'slices') {
        // Its slices, license and README sit in one folder; the whole file is kept out of public/ (fonts-src/legend/).
        expect(font.assetUrl).toBeNull()
        expect(font.licenseAssetUrl).toBe('/fonts/legend/' + assets[i] + '/' + licenseFile)
        expect(existsSync('public/fonts/legend/' + assets[i] + '.woff2')).toBe(false)
        expect(existsSync('fonts-src/legend/' + assets[i] + '.woff2')).toBe(true)
      } else {
        expect(font.id).toBe('neo-retro')
        expect(font.assetUrl).toBe('/fonts/legend/' + assets[i] + '.woff2')
        expect(font.licenseAssetUrl).toBe('/fonts/legend/licenses/' + licenseFile)
      }
      expect(existsSync('public' + font.licenseAssetUrl)).toBe(true)
      expect(font.canSubset).toBe(true)
      expect(font.canBundle).toBe(font.id !== 'neo-retro')
      expect(font.canEmbedInSvg).toBe(font.id !== 'neo-retro')
      expect(font.assetProvision).toBe(font.id === 'neo-retro' ? 'official-local' : 'bundled')
      expect(font.isAvailable).toBe(true)
    })
    expect(LEGEND_FONT_FACE_CSS).not.toMatch(/Rounded|DotGothic|Mochiy|Hachi|Hangyaku|Magical/)
  })
  it('serves in licenses/ only the license files the registry names', () => {
    // A sliced preset's license files sit next to its slices; licenses/ holds only those of presets kept whole.
    const named = LEGEND_FONT_PRESETS.map(font => font.licenseAssetUrl).filter(url => url.startsWith('/fonts/legend/licenses/'))
      .map(url => url.slice('/fonts/legend/licenses/'.length))
    expect(named).toEqual(['kaisotai-next-up-b-SOURCE.txt'])
    expect(readdirSync('public/fonts/legend/licenses').sort()).toEqual([...named].sort())
  })
  it.each([null, undefined, '', 'rounded', 'retro-kawaii', 'magical', 'unknown', 'toString', 123, {}, 'NEUTRAL'])('falls back safely for invalid ID %s', value => {
    expect(DEFAULT_LEGEND_FONT_PRESET).toBe('neutral')
    expect(resolveLegendFontPreset(value).id).toBe('neutral')
  })
  it('uses bundled Noto fallback, normal weights and swap without eager font loading', () => {
    // Only Neo Retro (in development) is here: every other preset's rules come from its file list (slices.ts),
    // with a unicode-range, when it is used.
    expect((LEGEND_FONT_FACE_CSS.match(/@font-face/g) ?? []).length).toBe(1)
    expect((LEGEND_FONT_FACE_CSS.match(/font-display:swap/g) ?? []).length).toBe(1)
    expect(LEGEND_FONT_FACE_CSS).toContain('font-family:"Legend Kaisotai Next UP B"')
    expect(LEGEND_FONT_FACE_CSS).not.toMatch(/Legend (Noto Sans JP|M PLUS 1p|Nikumaru|Kurobara Cinderella|Hakkou Mincho|BestTen CRT|851 Gochikakutto)/)
    expect(LEGEND_FONT_FACE_CSS).not.toMatch(/https?:|base64|local\(/)
    expect(LEGEND_FONT_PRESETS.map(font => legendFontRenderSpec(font).fontFamily)).toEqual(
      LEGEND_FONT_PRESETS.map((font, i) => '"' + font.cssFamily + '", ' + (i ? '"Legend Noto Sans JP", ' : '') + 'sans-serif'))
    expect(readFileSync('index.html', 'utf8')).not.toMatch(/rel=["']preload/)
  })
  it('uses the local official Neo Retro Web Font only in development', () => {
    expect(resolveNeoRetroFontDeployment({ baseUrl: '/studio/', development: true }))
      .toEqual({ assetUrl: '/studio/fonts/legend/kaisotai-next-up-b-600.woff2',
        assetProvision: 'official-local', isAvailable: true })
    expect(resolveNeoRetroFontDeployment({ baseUrl: '/', development: true,
      productionUrl: 'https://fonts.example.test/ignored.woff2' }).assetProvision).toBe('official-local')
  })
  it.each([undefined, '', '  ', '/fonts/legend/kaisotai.woff2', 'http://fonts.example.test/kaisotai.woff2',
    'https://user:secret@fonts.example.test/kaisotai.woff2', 'https://fonts.example.test/kaisotai.woff2#face',
    'https://fonts.example.test/not-a-font.css'])('makes an invalid or missing production Neo Retro URL explicitly unavailable: %s', productionUrl => {
    expect(resolveNeoRetroFontDeployment({ baseUrl: '/', development: false, productionUrl }))
      .toEqual({ assetUrl: null, assetProvision: 'external-unconfigured', isAvailable: false })
  })
  it('accepts an absolute HTTPS WOFF2 URL for the production Neo Retro face', () => {
    expect(resolveNeoRetroFontDeployment({ baseUrl: '/', development: false,
      productionUrl: ' https://fonts.example.test/legend/kaisotai-next-up-b-600.woff2?v=1 ' }))
      .toEqual({ assetUrl: 'https://fonts.example.test/legend/kaisotai-next-up-b-600.woff2?v=1',
        assetProvision: 'external', isAvailable: true })
  })
  it('separates App-only aliases from standalone SVG family references', () => {
    for (const font of LEGEND_FONT_PRESETS) {
      const external = legendFontExternalRenderSpec(font)
      expect(external.fontFamily).toContain(`"${font.fontName}"`)
      expect(external.fontFamily).not.toContain('Legend ')
      expect(external.fontWeight).toBe(font.fontWeight)
      expect(external.verticalOffsetEm ?? 0).toBe(font.verticalOffsetEm)
    }
    expect(legendFontExternalRenderSpec(resolveLegendFontPreset('pixel')).verticalOffsetEm).toBe(-.10)
  })
})
