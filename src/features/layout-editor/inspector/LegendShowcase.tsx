import { EditorViewport } from '../viewport/EditorViewport'
import { createLegendShowcaseCases } from './legendShowcaseFixtures'

const cases = createLegendShowcaseCases()

export function LegendShowcase() {
  return <main className="legend-showcase"><header>
    <p>indiviJewel Studio · Layout Editor</p><h1>Phase 11B · Legend Editor</h1>
    <p>単一KeyのTop 9 + Front 3を、Plain Textのままdraft・Validation・Historyを通して非破壊に編集します。</p>
  </header><div className="legend-comparisons">{cases.map(item => <section className="legend-case" id={'legend-' + item.id} key={item.id}>
    <h2>{item.title}</h2><p>{item.description}</p>
    <EditorViewport layout={item.layout} initialState={item.initialState} initialSelection={item.initialSelection}
      label={item.title} showInspector showSelectionStatus showMoveStatus showTransformStatus />
  </section>)}</div></main>
}

