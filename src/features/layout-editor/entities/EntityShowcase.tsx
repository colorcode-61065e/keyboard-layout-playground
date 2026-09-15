import { EditorViewport } from '../viewport/EditorViewport'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { createBrightGroupCases, createEntityShowcaseCases, createFormalLegendReturnLayout } from './showcaseFixtures'

const cases = createEntityShowcaseCases()
const brightCases = createBrightGroupCases()
const formalLegendReturnLayout = createFormalLegendReturnLayout()

function ProductionGroupCard({ item }: { item: (typeof brightCases)[number] }) {
  const visual = computeLayoutVisual(item.layout)
  const bounds = visual.groups[0]?.bounds
  const textColor = visual.groups[0]?.keyTheme.textColor.value
  const viewBox = bounds ? [bounds.x - .18, bounds.y - .18, bounds.width + .36, bounds.height + .36] : [-1, -1, 3, 3]
  return <article className="bright-group-card"><h3>{item.title} <small>{item.description}</small></h3>
    <p className="group-text-color">Group text {textColor}</p>
    <svg className="group-tone-artwork" role="img" aria-label={`${item.title} Group with production Deep text color`}
      viewBox={viewBox.join(' ')} style={{ background: visual.background.value }}>
      <LayoutArtwork visual={visual} resourceNamespace={`group-deep-${item.id}`} />
    </svg></article>
}

function FormalLegendReturn() {
  const grouped = computeLayoutVisual(formalLegendReturnLayout)
  const ungrouped = computeLayoutVisual(formalLegendReturnLayout, { showGroups: false })
  return <section className="formal-legend-return" aria-labelledby="formal-legend-return-title">
    <h3 id="formal-legend-return-title">Formal Legend color return</h3>
    <p>同じFormal Legend dataで、Group ONはDeep Group Text、Group OFFは赤default／青position overrideへ戻ります。</p>
    <div>{[{ title: 'Group ON · Deep override', visual: grouped },
      { title: 'Group OFF · Formal colors', visual: ungrouped }].map(item => <article key={item.title}>
        <h4>{item.title}</h4><svg className="group-tone-artwork" role="img" aria-label={item.title}
          viewBox="-0.25 -0.35 1.5 1.6" style={{ background: item.visual.background.value }}>
          <LayoutArtwork visual={item.visual} resourceNamespace={`formal-return-${item.title}`} />
        </svg></article>)}</div>
  </section>
}

export function EntityShowcase() {
  return <main className="entities-showcase"><header><p>indiviJewel Studio · Layout Editor</p>
    <h1>Phase 11C · Group / Tag Entity Manager</h1>
    <p>Layout-level Entityと複数Key membershipを、共通Document transaction・Validation・Historyで安全に編集します。</p>
  </header><div className="entities-comparisons">{cases.map(item => <section className="entities-case"
    id={'entities-' + item.id} key={item.id}><h2>{item.title}</h2><p>{item.description}</p>
    <EditorViewport layout={item.layout} initialState={item.initialState} initialSelection={item.initialSelection}
      label={item.title} showInspector showSelectionStatus showMoveStatus showTransformStatus />
  </section>)}</div>
  <section className="bright-group-showcase" aria-label="Production Deep Group Text Color"><h2>Bright Group colors · Production Deep Group Text</h2>
    <p>Bright Group surfaceは維持し、Group nameとDCS／JEWELの全Legendを同じDeep derived colorで描画します。</p>
    <div className="bright-group-grid">{brightCases.map(item => <ProductionGroupCard key={item.id} item={item} />)}</div>
    <FormalLegendReturn />
  </section></main>
}
