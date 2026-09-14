import { EditorViewport } from '../viewport/EditorViewport'
import { createSelectionShowcaseCases } from './showcaseFixtures'

const cases = createSelectionShowcaseCases()

export function SelectionShowcase() {
  return <main className="selection-showcase">
    <header><p>indiviJewel Studio · Layout Editor</p><h1>Phase 9A · Selection / Active Key / Hover / Hit Test</h1>
      <p>Formal Geometryから対象を解決します。click、Shift + click、Group decoration、zoom / pan後のHit Testを操作できます。</p></header>
    <div className="selection-comparisons">{cases.map(item => <section className="selection-case" id={'selection-' + item.id} key={item.id}>
      <h2>{item.title}</h2><p>{item.description}</p>
      <EditorViewport layout={item.layout} initialState={item.initialState}
        initialSelection={item.initialSelection} initialHover={item.initialHover}
        label={item.title} showSelectionStatus />
    </section>)}</div>
  </main>
}
