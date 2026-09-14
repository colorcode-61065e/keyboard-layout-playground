import { EditorViewport } from '../viewport/EditorViewport'
import { createMoveShowcaseCases } from './showcaseFixtures'

const cases = createMoveShowcaseCases()

export function MoveShowcase() {
  return <main className="move-showcase">
    <header><p>indiviJewel Studio · Layout Editor</p><h1>Phase 9B · Pointer Events / Move Gesture</h1>
      <p>4px（touch 8px）のscreen thresholdでclickとdragを分離し、開始Snapshotから決定的なMove Previewを作ります。</p></header>
    <div className="move-comparisons">{cases.map(item => <section className="move-case" id={'move-' + item.id} key={item.id}>
      <h2>{item.title}</h2><p>{item.description}</p>
      <EditorViewport layout={item.layout} initialState={item.initialState} initialSelection={item.initialSelection}
        label={item.title} showSelectionStatus showMoveStatus />
    </section>)}</div>
  </main>
}
