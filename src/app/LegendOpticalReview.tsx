import { useState } from 'react'
import { createDefaultKey, createDefaultLayout, createEmptyLegend } from '../core/model/defaults'
import { computeLayoutVisual } from '../core/rendering/layoutVisual'
import { createSettingsShowcaseLayout } from '../features/layout-editor/settings/showcaseFixtures'
import { LayoutArtwork } from '../features/layout-editor/rendering/LayoutArtwork'
import { legendFontRenderSpec, resolveLegendFontPreset } from '../shared/legend-fonts/registry'

const fixture = createSettingsShowcaseLayout()
const pixel = legendFontRenderSpec(resolveLegendFontPreset('pixel'))
const neutral = legendFontRenderSpec(resolveLegendFontPreset('neutral'))
const comparisons = [
  { label: 'Neutral · reference', font: neutral },
  { label: 'Pixel · before (0em)', font: { ...pixel, verticalOffsetEm: 0 } },
  ...[-.08, -.10, -.12].map(offset => ({ label: `Pixel · ${offset.toFixed(2)}em${offset === pixel.verticalOffsetEm ? ' · selected' : ''}`,
    font: { ...pixel, verticalOffsetEm: offset } })),
]
function creationFixture() {
  const layout = createDefaultLayout({ name: 'GUI creation defaults / existing unset' })
  layout.keys = [1, .84, 1].map((width, index) => {
    const key = createDefaultKey({ id: 'creation-' + index, primary: { width, height: 1 },
      position: { x: index * 1.4, y: 0 } })
    if (index === 2) key.legend = createEmptyLegend()
    key.legend.text.center = 'A'
    return key
  })
  return layout
}
export function LegendOpticalReview() {
  const [created, setCreated] = useState(creationFixture)
  const creationVisual = computeLayoutVisual(created, { legendFont: neutral })
  return <section id="bestten-optical-review" className="font-comparison-section" aria-label="BestTen optical review">
    <h2>BestTen CRT · vertical alignment</h2>
    <p>同じfixtureを補正前・−0.08 / −0.10 / −0.12emで比較。採用値は−0.10em。上3段はcenter、下段でsize 1–5と位置・回転・改行を確認できます。</p>
    <div className="font-comparison-grid">{comparisons.map(({ label, font }, index) => {
      const visual = computeLayoutVisual(fixture, { legendFont: font })
      return <article className="font-comparison-card" key={label}>
        <h3>{label}</h3><div className="font-comparison-scroll" tabIndex={0} role="region" aria-label={label}>
          <svg role="img" aria-label={label + ' alignment comparison'} viewBox="-.3 -.25 10 9"
            style={{ background: visual.background.value }}>
            <LayoutArtwork visual={visual} resourceNamespace={'optical-' + index} />
          </svg></div>
      </article>
    })}</div>
    <article id="new-key-default-review" className="font-comparison-card creation-default-review">
      <h3>New GUI Key / existing unset</h3>
      <p>左から新規1u：5、新規0.84u：5、既存unset：表示fallback 3。新規Key factoryで再生成して確認できます。</p>
      <button type="button" onClick={() => setCreated(creationFixture())}>Recreate default Keys</button>
      <svg role="img" aria-label="New 1u size 5, new narrow size 5, existing unset fallback 3" viewBox="-.2 -.2 4.2 1.4"
        style={{ width: '100%', maxWidth: 400, background: creationVisual.background.value }}>
        <LayoutArtwork visual={creationVisual} resourceNamespace="creation-defaults" />
      </svg>
    </article>
  </section>
}
