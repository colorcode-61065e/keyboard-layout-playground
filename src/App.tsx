import { lazy, Suspense, type ComponentType } from 'react'
import { LayoutEditorPage } from './app/LayoutEditorPage'
import type { ProductionPage } from './app/productionRouting'
import { SiteNav } from './app/site/SiteNav'
import { TomlGuidePage } from './features/toml-guide/TomlGuidePage'
import { LEGEND_FONT_FACE_CSS } from './shared/legend-fonts/registry'

// The TOML editor brings CodeMirror; only visitors of that page download it.
const TomlEditorPage = lazy(() => import('./features/toml-editor/TomlEditorPage').then(module => ({ default: module.TomlEditorPage })))

// Record keeps this in step with PRODUCTION_PAGES: a page without a component fails the build.
const PAGE_COMPONENTS: Readonly<Record<ProductionPage, ComponentType>> = {
  'layout-sandbox': LayoutEditorPage,
  'toml-guide': TomlGuidePage,
  'toml-editor': TomlEditorPage,
}

export function ProductionApp({ page }: { page: ProductionPage }) {
  const Page = PAGE_COMPONENTS[page]
  return <>
    <style>{LEGEND_FONT_FACE_CSS}</style>
    <SiteNav page={page} />
    <Suspense fallback={null}><Page /></Suspense>
  </>
}

export default ProductionApp
