interface ProductionPageDefinition {
  readonly path: string
  readonly title: string
}

/** Every implemented page. Adding a page here requires a component in App.tsx. */
export const PRODUCTION_PAGES = {
  home: { path: '/', title: 'indiviJewel Box' },
  keys: { path: '/keys', title: 'indiviJewel Box — indiviJewel Keys' },
  'keys-models': { path: '/keys/models', title: 'indiviJewel Box — 3D Models' },
  apps: { path: '/apps', title: 'indiviJewel Box — Apps' },
  'layout-sandbox': { path: '/apps/klp', title: 'indiviJewel Box — Keyboard Layout Playground' },
  'toml-guide': { path: '/apps/klp/guide', title: 'indiviJewel Box — KLP TOML Guide' },
  'death-metal-logo-generator': { path: '/apps/death-metal-logo-generator', title: 'indiviJewel Box — Death Metal Logo Generator' },
} as const satisfies Record<string, ProductionPageDefinition>

export type ProductionPage = keyof typeof PRODUCTION_PAGES

export interface ProductionRoute {
  readonly page: ProductionPage
  readonly canonicalUrl: string | null
}

// Paths a page was published at before it was renamed. They are rewritten to the page's current
// path, keeping the query and the hash (the guide's #toml= handoff included).
const LEGACY_PATHS: Readonly<Record<string, ProductionPage>> = {
  '/layout-sandbox': 'layout-sandbox',
  '/layout-playground': 'layout-sandbox',
  '/toml-guide': 'toml-guide',
}

// Unimplemented paths, including announced apps that have no page yet, open the top page.
const FALLBACK_PAGE: ProductionPage = 'home'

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
