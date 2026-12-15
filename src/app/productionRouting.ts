import { FALLBACK_PAGE, LEGACY_PATHS, PRODUCTION_PAGE_IDS, PRODUCTION_PAGES, type ProductionPage } from './productionPages'

// The page table lives in productionPages.ts, which the build reads too.
export { PRODUCTION_PAGES, type ProductionPage } from './productionPages'

export interface ProductionRoute {
  readonly page: ProductionPage
  readonly canonicalUrl: string | null
}

// Development-only entry queries that must not survive on a Production URL.
const DEVELOPMENT_QUERY_KEYS = ['editor', 'showcase']

/** The implemented page served at exactly this pathname, if any. */
export function findProductionPage(pathname: string): ProductionPage | undefined {
  return PRODUCTION_PAGE_IDS.find(page => PRODUCTION_PAGES[page].path === pathname)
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
