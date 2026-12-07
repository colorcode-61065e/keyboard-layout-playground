import type { ComponentType } from 'react'
import { LayoutEditorPage } from './app/LayoutEditorPage'
import type { ProductionPage } from './app/productionRouting'
import { AppsPage } from './app/site/AppsPage'
import { HomePage } from './app/site/HomePage'
import { KeyModelsPage } from './app/site/KeyModelsPage'
import { KeysPage } from './app/site/KeysPage'
import { SiteNav } from './app/site/SiteNav'
import { TomlGuidePage } from './features/toml-guide/TomlGuidePage'
import { DeathMetalLogoGeneratorPage } from './features/death-metal-logo-generator/DeathMetalLogoGeneratorPage'
import { LEGEND_FONT_FACE_CSS } from './shared/legend-fonts/registry'

// Record keeps this in step with PRODUCTION_PAGES: a page without a component fails the build.
const PAGE_COMPONENTS: Readonly<Record<ProductionPage, ComponentType>> = {
  home: HomePage,
  keys: KeysPage,
  'keys-models': KeyModelsPage,
  apps: AppsPage,
  'layout-sandbox': LayoutEditorPage,
  'toml-guide': TomlGuidePage,
  'death-metal-logo-generator': DeathMetalLogoGeneratorPage,
}

// Pages whose language select sits in the site navigation. The Playground and the guide still
// carry their own; moving them is a matter of setting them to true and removing theirs.
const LANGUAGE_SELECT_IN_NAV: Readonly<Record<ProductionPage, boolean>> = {
  home: true,
  keys: true,
  'keys-models': true,
  apps: true,
  'layout-sandbox': false,
  'toml-guide': false,
  'death-metal-logo-generator': true,
}

export function ProductionApp({ page }: { page: ProductionPage }) {
  const Page = PAGE_COMPONENTS[page]
  return <>
    <style>{LEGEND_FONT_FACE_CSS}</style>
    <SiteNav page={page} languageSelect={LANGUAGE_SELECT_IN_NAV[page]} />
    <Page />
  </>
}

export default ProductionApp
