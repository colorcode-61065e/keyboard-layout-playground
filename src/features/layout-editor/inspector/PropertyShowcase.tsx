import { EditorViewport } from '../viewport/EditorViewport'
import { createPropertyShowcaseCases } from './showcaseFixtures'

const cases = createPropertyShowcaseCases()

export function PropertyShowcase() {
  return <main className="property-showcase"><header>
    <p>indiviJewel Studio · Layout Editor</p><h1>Phase 11A · Property Transaction / Key Inspector</h1>
    <p>単一KeyのFormal属性を、local draft・Semantic Validation・Run Hint・Historyを通る1つのcommit pathで編集します。</p>
  </header><div className="property-comparisons">{cases.map(item => <section className="property-case" id={'property-' + item.id} key={item.id}>
    <h2>{item.title}</h2><p>{item.description}</p>
    <EditorViewport layout={item.layout} initialState={item.initialState} initialSelection={item.initialSelection}
      label={item.title} showInspector showSelectionStatus showMoveStatus showTransformStatus />
  </section>)}</div></main>
}
