import type { LegendFontRenderSpec } from '../../core/rendering/types'

export type LegendFontPresetId = 'neutral' | 'modern' | 'kawaii' | 'gothic' | 'starlight' | 'pixel' | 'neo-retro' | 'electric'
export const DEFAULT_LEGEND_FONT_PRESET: LegendFontPresetId = 'neutral'

export interface LegendFontPreset {
  readonly id: LegendFontPresetId
  readonly label: string
  readonly fontName: string
  readonly cssFamily: string
  /** Family name written to standalone SVG files; never the App-only CSS alias. */
  readonly externalFamily: string
  readonly fontWeight: 400 | 600 | 700 | 800
  readonly fontStyle: 'normal'
  readonly verticalOffsetEm: number
  readonly fallbackFamilies: readonly string[]
  readonly externalFallbackFamilies: readonly string[]
  /** The single font file of Neo Retro, the one preset kept whole; null for a sliced preset (see slices.ts) and unconfigured Neo Retro. */
  readonly assetUrl: string | null
  /** 'slices': one file per Unicode range, loaded through unicode-range (slices.ts); 'whole': one file. */
  readonly delivery: 'slices' | 'whole'
  readonly license: 'OFL-1.1' | 'MODI-MPLUS' | 'MPLUS' | 'MOJI-WAKU-TERMS' | '851-TERMS'
  readonly licenseAssetUrl: string
  readonly assetProvision: 'bundled' | 'official-local' | 'external' | 'external-unconfigured' | 'withheld'
  readonly isAvailable: boolean
  readonly canBundle: boolean
  readonly canSubset: boolean
  readonly canEmbedInSvg: boolean
}
const base = import.meta.env.BASE_URL + 'fonts/legend/'
const noto = 'Legend Noto Sans JP'

/**
 * Whether the Playground offers Neo Retro. false while it is not offered because of its terms of use (README): it cannot be
 * chosen in development or production, a stored choice shows as Neutral, and VITE_NEO_RETRO_FONT_URL is not read, so
 * neither that URL nor a Neo Retro @font-face reaches the build. Its definition, Canvas Legend drawing and showcase
 * stay. true restores the earlier behaviour: the local official file in development, VITE_NEO_RETRO_FONT_URL in
 * production.
 */
export const NEO_RETRO_ENABLED = false

export interface NeoRetroFontDeployment {
  readonly assetUrl: string | null
  readonly assetProvision: 'official-local' | 'external' | 'external-unconfigured' | 'withheld'
  readonly isAvailable: boolean
}

export function resolveNeoRetroFontDeployment({ baseUrl, development, productionUrl, enabled = NEO_RETRO_ENABLED }: {
  readonly baseUrl: string
  readonly development: boolean
  readonly productionUrl?: string
  /** Defaults to NEO_RETRO_ENABLED. */
  readonly enabled?: boolean
}): NeoRetroFontDeployment {
  if (!enabled) return { assetUrl: null, assetProvision: 'withheld', isAvailable: false }
  if (development) return {
    assetUrl: baseUrl + 'fonts/legend/kaisotai-next-up-b-600.woff2',
    assetProvision: 'official-local',
    isAvailable: true,
  }
  const candidate = productionUrl?.trim()
  if (candidate) {
    try {
      const url = new URL(candidate)
      if (url.protocol === 'https:' && !url.username && !url.password && !url.hash &&
        url.pathname.toLowerCase().endsWith('.woff2')) {
        return { assetUrl: url.href, assetProvision: 'external', isAvailable: true }
      }
    } catch { /* An invalid deployment value is handled as unavailable below. */ }
  }
  return { assetUrl: null, assetProvision: 'external-unconfigured', isAvailable: false }
}

const neoRetroDeployment = resolveNeoRetroFontDeployment({
  baseUrl: import.meta.env.BASE_URL,
  development: import.meta.env.DEV,
  // Read only while Neo Retro is offered: with NEO_RETRO_ENABLED false the build leaves the URL out.
  productionUrl: NEO_RETRO_ENABLED ? import.meta.env.VITE_NEO_RETRO_FONT_URL : undefined,
})

// Sliced presets, every preset but Neo Retro: their slices, license files and README are in
// fonts/legend/<asset>-<weight>/ (npm run fonts:slice). Their @font-face rules come from their generated file
// lists (slices.ts), with the characters each file draws as its unicode-range.
const SLICED: readonly LegendFontPresetId[] = ['neutral', 'modern', 'kawaii', 'gothic', 'starlight', 'pixel', 'electric']

function preset(id: LegendFontPresetId, label: string, fontName: string, cssFamily: string,
  asset: string, fontWeight: 400 | 600 | 700 | 800 = 400, license: LegendFontPreset['license'] = 'OFL-1.1',
  verticalOffsetEm = 0, deployment?: NeoRetroFontDeployment): LegendFontPreset {
  const sliced = SLICED.includes(id)
  const licenseFile = asset + (license === 'OFL-1.1' ? '-OFL.txt' : '-SOURCE.txt')
  return Object.freeze({ id, label, fontName, cssFamily, externalFamily: fontName, fontWeight, fontStyle: 'normal', verticalOffsetEm,
    fallbackFamilies: Object.freeze(id === 'neutral' ? ['sans-serif'] : [noto, 'sans-serif']),
    externalFallbackFamilies: Object.freeze(id === 'neutral' ? ['sans-serif'] : ['Noto Sans JP', 'sans-serif']),
    assetUrl: deployment ? deployment.assetUrl : sliced ? null : base + asset + '-' + fontWeight + '.woff2',
    delivery: sliced ? 'slices' : 'whole', license,
    licenseAssetUrl: base + (sliced ? asset + '-' + fontWeight + '/' : 'licenses/') + licenseFile,
    assetProvision: deployment?.assetProvision ?? 'bundled',
    isAvailable: deployment?.isAvailable ?? true,
    canBundle: id !== 'neo-retro', canSubset: true, canEmbedInSvg: id !== 'neo-retro' })
}

// v1 adopted Legend Font preset set. Neo Retro is an unchanged, Git-ignored official file.
// canBundle means public repository/package redistribution, not own-site web use.
// canEmbedInSvg is conservatively false for Neo Retro; no export permission is inferred.
// Permission flags describe the audited upstream terms; transformations/exports are not implemented here.
// Retain notices and follow each SOURCE/license when distributing future modified fonts.
export const LEGEND_FONT_PRESETS: readonly LegendFontPreset[] = Object.freeze([
  preset('neutral', 'Neutral', 'Noto Sans JP', noto, 'noto-sans-jp'),
  preset('modern', 'Modern', 'M PLUS 1p', 'Legend M PLUS 1p', 'm-plus-1p'),
  preset('kawaii', 'Kawaii', 'にくまるフォント', 'Legend Nikumaru', 'nikumaru-font', 800, 'MPLUS'),
  preset('gothic', 'Gothic', '黒薔薇シンデレラ', 'Legend Kurobara Cinderella', 'kurobara-cinderella', 400, 'MODI-MPLUS'),
  preset('starlight', 'Starlight', '白光明朝', 'Legend Hakkou Mincho', 'hakkou-mincho', 600),
  preset('pixel', 'Pixel', 'BestTen CRT', 'Legend BestTen CRT', 'bestten-crt', 700, 'MPLUS', -.10),
  preset('neo-retro', 'Neo Retro', '廻想体 ネクスト ユーピー（B）', 'Legend Kaisotai Next UP B', 'kaisotai-next-up-b', 600, 'MOJI-WAKU-TERMS', 0, neoRetroDeployment),
  preset('electric', 'Electric', '851ゴチカクット', 'Legend 851 Gochikakutto', '851-gochikakutto', 400, '851-TERMS'),
])
/** The presets a person can choose here: those available in this build (Neo Retro only when offered). */
export const SELECTABLE_LEGEND_FONT_PRESETS: readonly LegendFontPreset[] = Object.freeze(LEGEND_FONT_PRESETS.filter(font => font.isAvailable))
export function resolveLegendFontPreset(value: unknown): LegendFontPreset {
  const preset = LEGEND_FONT_PRESETS.find(item => item.id === value)
  return preset?.isAvailable ? preset : LEGEND_FONT_PRESETS[0]
}
export function legendFontRenderSpec(preset: LegendFontPreset): LegendFontRenderSpec {
  return { fontFamily: [preset.cssFamily, ...preset.fallbackFamilies]
    .map(name => name === 'sans-serif' ? name : '"' + name + '"').join(', '),
    fontWeight: preset.fontWeight, fontStyle: preset.fontStyle, verticalOffsetEm: preset.verticalOffsetEm }
}
export function legendFontExternalRenderSpec(preset: LegendFontPreset): LegendFontRenderSpec {
  return { fontFamily: [preset.externalFamily, ...preset.externalFallbackFamilies]
    .map(name => name === 'sans-serif' ? name : '"' + name + '"').join(', '),
    fontWeight: preset.fontWeight, fontStyle: preset.fontStyle, verticalOffsetEm: preset.verticalOffsetEm }
}
// The rule of Neo Retro, the one preset not sliced; the other presets' rules are added when
// they are used (slices.ts). Definitions do not fetch fonts. The browser requests only faces used by rendered text.
export const LEGEND_FONT_FACE_CSS = LEGEND_FONT_PRESETS.filter(font => !SLICED.includes(font.id)).map(font => font.assetUrl
  ? '@font-face{font-family:"' + font.cssFamily + '";src:url("' + font.assetUrl +
    '") format("woff2");font-weight:' + font.fontWeight + ';font-style:normal;font-display:swap;}'
  : '').filter(Boolean).join('\n')

export interface LegendFontPreferenceControl {
  readonly presetId: LegendFontPresetId
  readonly onChange: (id: LegendFontPresetId) => void
}
