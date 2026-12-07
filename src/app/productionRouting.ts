interface ProductionPageDefinition {
  readonly path: string
  readonly title: string
}

/** Every implemented page. Adding a page here requires a component in App.tsx. */
export const PRODUCTION_PAGES = {
  'layout-sandbox': { path: '/', title: 'Keyboard Layout Playground' },
  'toml-guide': { path: '/guide', title: 'KLP TOML Guide — Keyboard Layout Playground' },
  'toml-editor': { path: '/toml-editor', title: 'KLP TOML Editor — Keyboard Layout Playground' },
} as const satisfies Record<string, ProductionPageDefinition>

export type ProductionPage = keyof typeof PRODUCTION_PAGES

export interface ProductionRoute {
  readonly page: ProductionPage
  readonly canonicalUrl: string | null
}

// Paths a page was published at before it moved. They are rewritten to the page's current path,
// keeping the query and the hash (the guide's #toml= handoff included). The /apps/klp paths are
// from the time the Playground was a page of the indiviJewel Box site; links to them are
// redirected to this origin with the path kept.
const LEGACY_PATHS: Readonly<Record<string, ProductionPage>> = {
  '/apps/klp': 'layout-sandbox',
  '/apps/klp/guide': 'toml-guide',
  '/layout-sandbox': 'layout-sandbox',
  '/layout-playground': 'layout-sandbox',
  '/toml-guide': 'toml-guide',
}

// Unimplemented paths open the Playground.
const FALLBACK_PAGE: ProductionPage = 'layout-sandbox'

// Development-only entry queries that must not survive on a Production URL.
const DEVELOPMENT_QUERY_KEYS = ['editor', 'showcase']

const PAGE_IDS = Object.keys(PRODUCTION_PAGES) as ProductionPage[]

/** The implemented page served at exactly this pathname, if any. */
export function findProductionPage(pathname: string): ProductionPage | undefined {
  return PAGE_IDS.find(page => PRODUCTION_PAGES[page].path === pathname)
}

// A trailing slash names the same page: /keys/ and /toml-guide/ resolve as /keys and /toml-guide.
function withoutTrailingSlash(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/'
}

export function resolveProductionRoute(url: URL): ProductionRoute {
  const pathname = withoutTrailingSlash(url.pathname)
  const page = findProductionPage(pathname) ?? LEGACY_PATHS[pathname] ?? FALLBACK_PAGE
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
