import { useState } from 'react'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { DEFAULT_RENDER_TOKENS } from '../../../core/rendering/tokens'
import type { RenderTokens } from '../../../core/rendering/types'
import { LayoutArtwork } from './LayoutArtwork'
import { createCornerLegendComparisonCases, createTopHighlightComparisonCase, createJewelBrassComparisonCase, createJewelDetailCases, createDsaPositionComparisonCase, createJewelStoneComparisonCase, createLightingComparisonCases,
  createProfileRowComparisonCases, createRaisedDetailCases, createShowcaseCases,
  SHOWCASE_BASELINE_RENDER_TOKENS } from './showcaseFixtures'

const cases = createShowcaseCases().filter(item => !item.title.endsWith(' / Profile Row'))
const lightingCases = createLightingComparisonCases()
const profileRowCases = createProfileRowComparisonCases()
const focusedCases = [createDsaPositionComparisonCase(), createJewelStoneComparisonCase()]
const jewelDetails = createJewelDetailCases()
const highlightComparison = createTopHighlightComparisonCase()
const brassComparison = createJewelBrassComparisonCase()
const detailCases = createRaisedDetailCases()
const cornerLegendCases = createCornerLegendComparisonCases()
function ShowcaseArtwork({ item, tokens, resourceNamespace, scale = 78 }: {
  item: { title: string; layout: Parameters<typeof computeLayoutVisual>[0]; width: number; height: number }
  tokens: RenderTokens
  resourceNamespace: string
  scale?: number
}) {
  const visual = computeLayoutVisual(item.layout, { tokens })
  return <svg role="img" aria-label={item.title} viewBox={[-.3, -.3, item.width + .6, item.height + .6].join(' ')}
    width={(item.width + .6) * scale} height={(item.height + .6) * scale} style={{ background: visual.background.value }}>
    <LayoutArtwork visual={visual} resourceNamespace={resourceNamespace} />
  </svg>
}
export function RenderingShowcase() {
  const [baseShadowAmount, setBaseShadowAmount] = useState(DEFAULT_RENDER_TOKENS.surface.baseShadowAmount)
  const tokens = { ...DEFAULT_RENDER_TOKENS, surface: { ...DEFAULT_RENDER_TOKENS.surface, baseShadowAmount } }
  return <main className="showcase">
    <header><p>indiviJewel Studio · Layout Editor</p><h1>Phase 8A · Static SVG showcase</h1>
      <p>Baselineは直前Revisedの固定snapshotです。stepped visual・Group overlayのpadding／名前位置は未確定です。</p>
      <label>DCS / OEM / DSA / SA / CHICKLET / FLAT base shadow: {baseShadowAmount.toFixed(3)} <input type="range" min="0" max="0.2" step="0.005"
        value={baseShadowAmount} onChange={event => setBaseShadowAmount(Number(event.target.value))} /></label>
    </header>
    <section className="showcase-lighting-comparison" aria-labelledby="lighting-comparison-title">
      <h2 id="lighting-comparison-title">Solid Top + Base Lighting Comparison</h2>
      <p>Baselineは1,717-test時点のRevisedです。現在のStandard Top highlightを固定し、後続調整との回帰比較に使います。</p>
      <div className="lighting-comparison-grid">{lightingCases.map((item, index) => <article key={item.profile}>
        <h3>{item.profile}</h3>
        <div className="lighting-comparison-row"><strong>Baseline</strong>
          <ShowcaseArtwork item={item} tokens={SHOWCASE_BASELINE_RENDER_TOKENS}
            resourceNamespace={'lighting-baseline-' + index} /></div>
        <div className="lighting-comparison-row"><strong>Revised</strong>
          <ShowcaseArtwork item={item} tokens={tokens} resourceNamespace={'lighting-revised-' + index} /></div>
      </article>)}</div>
    </section>
    <section className="showcase-lighting-comparison" aria-labelledby="profile-row-comparison-title">
      <h2 id="profile-row-comparison-title">Profile Row · unset visual fallback</h2>
      <p>両側ともDCS / OEM / SAのunsetをR1として描画します。Formal値は未指定のままです。</p>
      <div className="lighting-comparison-grid">{profileRowCases.map((item, index) => <article key={item.title}>
        <h3>{item.title}</h3>
        <div className="lighting-comparison-row"><strong>Baseline</strong>
          <ShowcaseArtwork item={item} tokens={SHOWCASE_BASELINE_RENDER_TOKENS}
            resourceNamespace={'row-baseline-' + index} scale={70} /></div>
        <div className="lighting-comparison-row"><strong>Revised</strong>
          <ShowcaseArtwork item={item} tokens={tokens} resourceNamespace={'row-revised-' + index} scale={70} /></div>
      </article>)}</div>
    </section>
    <section className="showcase-lighting-comparison" aria-labelledby="corner-legend-comparison-title">
      <h2 id="corner-legend-comparison-title">Corner Legend at Normal Key Size</h2>
      <p>DCS / LAK / FLATの同じ1u Keyで、Top Surfaceの4 cornerをBaseline 0.04u / Revised 0.05uで比較します。</p>
      <div className="lighting-comparison-grid">{cornerLegendCases.map((item, index) => <article key={item.title}>
        <h3>{item.title}</h3>
        <div className="lighting-comparison-row"><strong>Baseline</strong>
          <ShowcaseArtwork item={item} tokens={SHOWCASE_BASELINE_RENDER_TOKENS}
            resourceNamespace={'corner-baseline-' + index} scale={95} /></div>
        <div className="lighting-comparison-row"><strong>Revised</strong>
          <ShowcaseArtwork item={item} tokens={tokens} resourceNamespace={'corner-revised-' + index} scale={95} /></div>
      </article>)}</div>
    </section>
    <section className="showcase-lighting-comparison" aria-labelledby="focused-comparison-title">
      <h2 id="focused-comparison-title">DSA position + JEWEL stone treatment</h2>
      <p>同じ色・寸法で、DSAのTop位置とJEWELのlight / mid / dark stoneを比較します。</p>
      <div className="lighting-comparison-grid">{focusedCases.map((item, index) => <article key={item.title}>
        <h3>{item.title}</h3>
        <div className="lighting-comparison-row"><strong>Baseline</strong>
          <ShowcaseArtwork item={item} tokens={SHOWCASE_BASELINE_RENDER_TOKENS}
            resourceNamespace={'focused-baseline-' + index} scale={110} /></div>
        <div className="lighting-comparison-row"><strong>Revised</strong>
          <ShowcaseArtwork item={item} tokens={tokens} resourceNamespace={'focused-revised-' + index} scale={110} /></div>
      </article>)}</div>
    </section>
    <section className="showcase-lighting-comparison" aria-labelledby="jewel-detail-title">
      <h2 id="jewel-detail-title">JEWEL · enlarged reflection detail</h2>
      <p>左から light / mid / dark。同じ色・寸法で、specularの約1.5倍の広がりを比較します。orientation / fade / strength、gloss、content位置は維持しています。</p>
      <div className="lighting-comparison-grid jewel-detail-grid">{jewelDetails.map((item, index) => <article key={item.title}>
        <h3>{item.title}</h3>
        <div className="lighting-comparison-row"><strong>Baseline</strong>
          <ShowcaseArtwork item={item} tokens={SHOWCASE_BASELINE_RENDER_TOKENS}
            resourceNamespace={'jewel-detail-baseline-' + index} scale={230} /></div>
        <div className="lighting-comparison-row"><strong>Revised</strong>
          <ShowcaseArtwork item={item} tokens={tokens} resourceNamespace={'jewel-detail-revised-' + index} scale={230} /></div>
      </article>)}</div>
    </section>
    <section className="showcase-lighting-comparison" aria-labelledby="top-highlight-comparison-title">
      <h2 id="top-highlight-comparison-title">Standard Top Highlight Comparison</h2>
      <p>同じmid色で左上edgeの明るさを比較します。LCKは凹面表現を維持しています。</p>
      <div className="top-highlight-strip"><div className="lighting-comparison-row"><strong>Baseline</strong>
        <ShowcaseArtwork item={highlightComparison} tokens={SHOWCASE_BASELINE_RENDER_TOKENS}
          resourceNamespace="top-highlight-baseline" scale={95} /></div>
      <div className="lighting-comparison-row"><strong>Revised</strong>
        <ShowcaseArtwork item={highlightComparison} tokens={tokens} resourceNamespace="top-highlight-revised" scale={95} /></div></div>
    </section>
    <section className="showcase-lighting-comparison" aria-labelledby="brass-comparison-title">
      <h2 id="brass-comparison-title">JEWEL · muted brass lighting</h2>
      <p>同じpurple stoneとlight / mid / dark baseでrimの色と控えめな陰影を比較します。</p>
      <div className="lighting-comparison-row"><strong>Baseline</strong>
        <ShowcaseArtwork item={brassComparison} tokens={SHOWCASE_BASELINE_RENDER_TOKENS}
          resourceNamespace="brass-baseline" scale={145} /></div>
      <div className="lighting-comparison-row"><strong>Revised</strong>
        <ShowcaseArtwork item={brassComparison} tokens={tokens} resourceNamespace="brass-revised" scale={145} /></div>
    </section>
    <section className="showcase-raised-details" aria-labelledby="raised-detail-title">
      <h2 id="raised-detail-title">Raised body + smaller face · detail comparison</h2>
      <p>Revised · 上から light / mid / dark。左上partial highlightと右下side wall、少し広い下側wallを確認できます。</p>
      {detailCases.map((item, index) => <section className="showcase-case" key={item.title}>
        <h3>{item.title}</h3>
        <ShowcaseArtwork item={item} tokens={tokens} resourceNamespace={'raised-detail-' + index} scale={150} />
      </section>)}
    </section>
    <div className="showcase-cases">{cases.map((item, index) => {
      return <section className="showcase-case" key={item.title}><h2>{item.title}</h2>
        <ShowcaseArtwork item={item} tokens={tokens} resourceNamespace={'showcase-' + index} />
      </section>
    })}</div>
  </main>
}
