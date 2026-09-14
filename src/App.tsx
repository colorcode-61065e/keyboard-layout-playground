import { RenderingShowcase } from './features/layout-editor/rendering/RenderingShowcase'
import { ViewportShowcase } from './features/layout-editor/viewport/ViewportShowcase'
import { SelectionShowcase } from './features/layout-editor/selection/SelectionShowcase'
import { MoveShowcase } from './features/layout-editor/move/MoveShowcase'
import { TransformShowcase } from './features/layout-editor/controls/TransformShowcase'
import { PropertyShowcase } from './features/layout-editor/inspector/PropertyShowcase'
import './App.css'

export default function App() {
  const showcase = new URLSearchParams(window.location.search).get('showcase')
  const viewport = showcase === 'viewport'
  const selection = showcase === 'selection'
  const move = showcase === 'move'
  const transform = showcase === 'transform'
  const property = showcase === 'property'
  return <>
    <nav className="showcase-nav" aria-label="Showcases">
      <a href="/" aria-current={!viewport && !selection && !move && !transform && !property ? 'page' : undefined}>Phase 8A Final Baseline</a>
      <a href="/?showcase=viewport" aria-current={viewport ? 'page' : undefined}>Phase 8B Viewport</a>
      <a href="/?showcase=selection" aria-current={selection ? 'page' : undefined}>Phase 9A Selection</a>
      <a href="/?showcase=move" aria-current={move ? 'page' : undefined}>Phase 9B Move</a>
      <a href="/?showcase=transform" aria-current={transform ? 'page' : undefined}>Phase 10 Transform</a>
      <a href="/?showcase=property" aria-current={property ? 'page' : undefined}>Phase 11A Inspector</a>
    </nav>
    {property ? <PropertyShowcase /> : transform ? <TransformShowcase /> : move ? <MoveShowcase /> : selection ? <SelectionShowcase /> : viewport ? <ViewportShowcase /> : <RenderingShowcase />}
  </>
}
