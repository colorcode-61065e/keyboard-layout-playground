import type { ComponentType } from 'react'
import { LayoutEditorPage } from './app/LayoutEditorPage'
import { PageShell } from './app/PageShell'
import type { ProductionPage } from './app/productionPages'
import { TomlEditorPage } from './features/toml-editor/TomlEditorPage'
import { TomlGuidePage } from './features/toml-guide/TomlGuidePage'

// Every page in one app, for the development server (DevelopmentApp) and tests. Production does not use it: each
// page's HTML loads its own entry (src/entries/), which renders PageShell with that page only.
// Record keeps this in step with PRODUCTION_PAGES: a page without a component fails the build.
const PAGE_COMPONENTS: Readonly<Record<ProductionPage, ComponentType>> = {
  'layout-sandbox': LayoutEditorPage,
  'toml-guide': TomlGuidePage,
  'toml-editor': TomlEditorPage,
}

export function ProductionApp({ page }: { page: ProductionPage }) {
  return <PageShell page={page} Page={PAGE_COMPONENTS[page]} />
}

export default ProductionApp
