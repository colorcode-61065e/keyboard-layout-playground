interface ProductionPageDefinition {
  readonly path: string
  readonly title: string
}

/** Every implemented Studio page. Adding a page here requires a component in App.tsx. */
export const PRODUCTION_PAGES = {
  'layout-sandbox': { path: '/layout-sandbox', title: 'indiviJewel Studio — Keyboard Layout Sandbox' },
  'toml-guide': { path: '/toml-guide', title: 'indiviJewel Studio — Sandbox TOML Guide' },
} as const satisfies Record<string, ProductionPageDefinition>

export type ProductionPage = keyof typeof PRODUCTION_PAGES

export interface ProductionRoute {
  readonly page: ProductionPage
  readonly canonicalUrl: string | null
}

// Unimplemented Studio paths use the editor until they have their own page.
const FALLBACK_PAGE: ProductionPage = 'layout-sandbox'

// Development-only entry queries that must not survive on a Production URL.
const DEVELOPMENT_QUERY_KEYS = ['editor', 'showcase']

const PAGE_IDS = Object.keys(PRODUCTION_PAGES) as ProductionPage[]

/** The implemented page served at exactly this pathname, if any. */
export function findProductionPage(pathname: string): ProductionPage | undefined {
  return PAGE_IDS.find(page => PRODUCTION_PAGES[page].path === pathname)
}

export function resolveProductionRoute(url: URL): ProductionRoute {
  const page = findProductionPage(url.pathname) ?? FALLBACK_PAGE
  const canonical = new URL(url.href)
  canonical.pathname = PRODUCTION_PAGES[page].path
  // delete() re-serializes the whole query, so only touch it when a key is present.
  for (const key of DEVELOPMENT_QUERY_KEYS) {
    if (canonical.searchParams.has(key)) canonical.searchParams.delete(key)
  }

  const currentUrl = url.pathname + url.search + url.hash
  const canonicalUrl = canonical.pathname + canonical.search + canonical.hash
  return { page, canonicalUrl: canonicalUrl === currentUrl ? null : canonicalUrl }
}

export function normalizeProductionLocation(location: Location, history: History): ProductionPage {
  const route = resolveProductionRoute(new URL(location.href))
  if (route.canonicalUrl !== null) history.replaceState(history.state, '', route.canonicalUrl)
  return route.page
}
