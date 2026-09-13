import { EditorViewport } from './EditorViewport'
import { createViewportCases } from './showcaseFixtures'

const cases = createViewportCases()
export function ViewportShowcase() {
  return <main className="viewport-showcase">
    <header><p>indiviJewel Studio · Layout Editor</p><h1>Phase 8B · Viewport / Grid / pan / zoom</h1>
      <p>World座標のArtworkとGridをviewBoxで表示します。各canvasのFitで全体表示に戻せます。</p></header>
    <div className="viewport-comparisons">{cases.map(item => <section className="viewport-case" id={'viewport-' + item.id} key={item.id}>
      <h2>{item.title}</h2><p>{item.description}</p>
      <EditorViewport layout={item.layout} initialState={item.initialState} label={item.title} />
    </section>)}</div>
  </main>
}
