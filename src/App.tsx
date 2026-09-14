import { RenderingShowcase } from './features/layout-editor/rendering/RenderingShowcase'
import { ViewportShowcase } from './features/layout-editor/viewport/ViewportShowcase'
import { SelectionShowcase } from './features/layout-editor/selection/SelectionShowcase'
import './App.css'

export default function App() {
  const showcase = new URLSearchParams(window.location.search).get('showcase')
  const viewport = showcase === 'viewport'
  const selection = showcase === 'selection'
  return <>
    <nav className="showcase-nav" aria-label="Showcases">
      <a href="/" aria-current={!viewport && !selection ? 'page' : undefined}>Phase 8A Final Baseline</a>
      <a href="/?showcase=viewport" aria-current={viewport ? 'page' : undefined}>Phase 8B Viewport</a>
      <a href="/?showcase=selection" aria-current={selection ? 'page' : undefined}>Phase 9A Selection</a>
    </nav>
    {selection ? <SelectionShowcase /> : viewport ? <ViewportShowcase /> : <RenderingShowcase />}
  </>
}
