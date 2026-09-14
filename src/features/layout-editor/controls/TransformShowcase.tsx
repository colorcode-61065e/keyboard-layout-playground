import { EditorViewport } from '../viewport/EditorViewport'
import { createTransformShowcaseCases } from './showcaseFixtures'

const cases = createTransformShowcaseCases()

export function TransformShowcase() {
  return <main className="transform-showcase">
    <header><p>indiviJewel Studio · Layout Editor</p><h1>Phase 10 · Rotation / Resize / Editor Controls</h1>
      <p>青いEditor ControlはStatic Artworkの外側です。Panを最優先し、handle操作は開始Snapshotからpreviewして1 History entryへ確定します。</p></header>
    <div className="transform-comparisons">{cases.map(item => <section className="transform-case" id={'transform-' + item.id} key={item.id}>
      <h2>{item.title}</h2><p>{item.description}</p>
      <EditorViewport layout={item.layout} initialState={item.initialState} initialSelection={item.initialSelection}
        initialTransformMode={item.initialTransformMode} initialAnchor={item.initialAnchor}
        label={item.title} showSelectionStatus showMoveStatus showTransformStatus />
    </section>)}</div>
  </main>
}
