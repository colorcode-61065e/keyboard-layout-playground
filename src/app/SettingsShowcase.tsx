import { LegendOpticalReview } from './LegendOpticalReview'
import { MultiPropertyShowcase } from './MultiPropertyShowcase'
import { computeLayoutVisual } from '../core/rendering/layoutVisual'
import { LayoutArtwork } from '../features/layout-editor/rendering/LayoutArtwork'
import { createSettingsShowcaseLayout } from '../features/layout-editor/settings/showcaseFixtures'
import { LEGEND_FONT_PRESETS, legendFontRenderSpec } from '../shared/legend-fonts/registry'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { useTranslation } from 'react-i18next'
import { legendFontDisplayName } from '../shared/i18n/legendFontDisplayName'

const fixture = createSettingsShowcaseLayout()
export function SettingsShowcase() {
  const { t } = useTranslation()
  return <main className="settings-showcase"><header><p>indiviJewel Studio · Layout Editor</p>
    <h1>Phase 11D · Settings &amp; Legend Fonts</h1><span className="settings-review-status">User reviewed · Committed</span>
    <p>SettingsはLayoutのUndo / Redo対象。Legend Fontはこの端末の表示設定です。下の8枚は同じLayoutを使用し、fontだけを変更しています。</p>
  <nav className="font-comparison-index" aria-label="Settings review sections"><a href="#bestten-optical-review">BestTen optical review</a><a href="#new-key-default-review">New Key defaults</a><a href="#multi-key-properties">Multi-key Properties</a><a href="#font-comparison-heading">Eight adopted fonts</a></nav>
  </header><section aria-label="Interactive Settings"><h2>Settings in the Editor</h2>
    <DisplayPreferenceEditor layout={fixture} initialInspectorTab="settings" />
  </section><LegendOpticalReview /><MultiPropertyShowcase /><section className="font-comparison-section" aria-labelledby="font-comparison-heading">
    <h2 id="font-comparison-heading">Eight adopted fonts, one layout</h2>
    <p>基本Legend sizeは5。上3段：Latin・日本語・記号（1文字は0.84 / 0.89 / 1u、複数文字は1.25〜2.25u）。中央：改行・回転・JEWEL・ISO Enter。その下のAa あ段だけsize 1 → 5、最下段は代表位置・Group theme。</p>
    <p>Neutral / Modernの比較、にくまるの太さ、Gothicの小サイズ、Starlightの明朝感、Pixel / Neo Retro / Electricの差を確認してください。♡はNeo Retroで欠字fallback、Electricでは空glyphです。</p>
    <nav className="font-comparison-index" aria-label="Font comparisons">{LEGEND_FONT_PRESETS.map(font =>
      <a key={font.id} href={'#font-' + font.id}>{font.label}</a>)}</nav>
    <div className="font-comparison-grid">{LEGEND_FONT_PRESETS.map(font => {
      const visual = computeLayoutVisual(fixture, { legendFont: legendFontRenderSpec(font) })
      return <article key={font.id} id={'font-' + font.id} className="font-comparison-card">
        <h3>{font.label}</h3><p>{legendFontDisplayName(font.id, t)} · {font.fontWeight} / normal{
          font.id === 'neo-retro' ? ' · ♡ missing — Noto Sans JP fallback'
            : font.id === 'electric' ? ' · ♡ Known empty glyph — may remain blank'
            : font.id === 'kawaii' ? ' · Original 800 face'
            : font.id === 'pixel' ? ' · Original 700 / Bold face · −0.10em optical correction'
            : font.id === 'starlight' ? ' · Original 600 face' : ''}</p>
        <div className="font-comparison-scroll" tabIndex={0} role="region" aria-label={font.label + ' font comparison'}>
          <svg role="img" aria-label={font.label + ' legends: Latin, Japanese, arrows, star and heart'}
            viewBox="-.3 -.25 10 9" style={{ background: visual.background.value }}>
            <LayoutArtwork visual={visual} resourceNamespace={'font-' + font.id} />
          </svg></div>
        <div className="font-comparison-caption">Size 1 → 5: Aa あ · Positions: TL / TC / C / BR / Front<br />
          Group name retains its original font. Same Formal layout; Pixel has a visual-only vertical correction.</div>
      </article>
    })}</div>
  </section></main>
}
