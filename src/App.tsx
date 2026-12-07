import type { ComponentType } from 'react'
import { LayoutEditorPage } from './app/LayoutEditorPage'
import type { ProductionPage } from './app/productionRouting'
import { SiteNav } from './app/site/SiteNav'
import { TomlGuidePage } from './features/toml-guide/TomlGuidePage'
import { LEGEND_FONT_FACE_CSS } from './shared/legend-fonts/registry'

// Record keeps this in step with PRODUCTION_PAGES: a page without a component fails the build.
const PAGE_COMPONENTS: Readonly<Record<ProductionPage, ComponentType>> = {
  'layout-sandbox': LayoutEditorPage,
  'toml-guide': TomlGuidePage,
}

export function ProductionApp({ page }: { page: ProductionPage }) {
  const Page = PAGE_COMPONENTS[page]
  return <>
    <style>{LEGEND_FONT_FACE_CSS}</style>
    <SiteNav page={page} />
    <Page />
  </>
}

export default ProductionApp
