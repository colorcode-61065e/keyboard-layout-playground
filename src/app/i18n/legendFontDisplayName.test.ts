import { describe, expect, it } from 'vitest'
import { legendFontIdentity } from '../../core/rendering/imageExport'
import {
  LEGEND_FONT_PRESETS,
  legendFontExternalRenderSpec,
  legendFontRenderSpec,
} from '../../shared/legend-fonts/registry'
import { createAppI18n } from './i18n'
import { LEGEND_FONT_DISPLAY_NAME_KEYS, legendFontDisplayName } from './legendFontDisplayName'

const expected = {
  en: ['Noto Sans JP', 'M PLUS 1p', 'Nikumaru Font', 'Kurobara Cinderella', 'Hakkou Mincho', 'BestTen-CRT', 'Kaisotai Next UP B', '851Gkktt'],
  ja: ['Noto Sans JP', 'M PLUS 1p', 'にくまるフォント', '黒薔薇シンデレラ', '白光明朝', 'ベストテンCRT', '廻想体 ネクスト ユーピー（B）', '851ゴチカクット'],
} as const

describe('localized Legend Font display names', () => {
  it('covers every preset with a non-empty semantic key and exact Japanese and English display names', () => {
    expect(Object.keys(LEGEND_FONT_DISPLAY_NAME_KEYS)).toEqual(LEGEND_FONT_PRESETS.map(preset => preset.id))
    for (const locale of ['en', 'ja'] as const) {
      const t = createAppI18n(locale).t
      const names = LEGEND_FONT_PRESETS.map(preset => legendFontDisplayName(preset.id, t))
      expect(names).toEqual(expected[locale])
      expect(names.every(name => name.trim().length > 0)).toBe(true)
    }
  })

  it('does not expose the six Japanese-only names in English product display names', () => {
    const t = createAppI18n('en').t
    const names = LEGEND_FONT_PRESETS.map(preset => legendFontDisplayName(preset.id, t))
    for (const japaneseName of expected.ja.slice(2)) expect(names).not.toContain(japaneseName)
  })

  it('changes display text without changing registry or render/export identities', () => {
    const en = createAppI18n('en').t
    const ja = createAppI18n('ja').t
    for (const preset of LEGEND_FONT_PRESETS) {
      const registryBefore = structuredClone(preset)
      const renderBefore = legendFontRenderSpec(preset)
      const externalBefore = legendFontExternalRenderSpec(preset)
      const identityBefore = legendFontIdentity(externalBefore)
      legendFontDisplayName(preset.id, en)
      legendFontDisplayName(preset.id, ja)
      expect(preset).toEqual(registryBefore)
      expect(legendFontRenderSpec(preset)).toEqual(renderBefore)
      expect(legendFontExternalRenderSpec(preset)).toEqual(externalBefore)
      expect(legendFontIdentity(legendFontExternalRenderSpec(preset))).toBe(identityBefore)
    }
  })
})
