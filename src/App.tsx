import { RenderingShowcase } from './features/layout-editor/rendering/RenderingShowcase'
import { ViewportShowcase } from './features/layout-editor/viewport/ViewportShowcase'
import './App.css'

export default function App() {
  const viewport = new URLSearchParams(window.location.search).get('showcase') === 'viewport'
  return <>
    <nav className="showcase-nav" aria-label="Showcases">
      <a href="/" aria-current={!viewport ? 'page' : undefined}>Phase 8A Final Baseline</a>
      <a href="/?showcase=viewport" aria-current={viewport ? 'page' : undefined}>Phase 8B Viewport</a>
    </nav>
    {viewport ? <ViewportShowcase /> : <RenderingShowcase />}
  </>
}
