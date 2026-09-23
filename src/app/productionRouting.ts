export type ProductionPage = 'layout-sandbox'

export interface ProductionRoute {
  readonly page: ProductionPage
  readonly canonicalUrl: string | null
}

const LAYOUT_SANDBOX_PATH = '/layout-sandbox'

export function resolveProductionRoute(url: URL): ProductionRoute {
  // Unimplemented Studio paths use the editor until they have their own page.
  const canonical = new URL(url.href)
  canonical.pathname = LAYOUT_SANDBOX_PATH
  if (canonical.searchParams.has('editor')) canonical.searchParams.delete('editor')
  if (canonical.searchParams.has('showcase')) canonical.searchParams.delete('showcase')

  const currentUrl = url.pathname + url.search + url.hash
  const canonicalUrl = canonical.pathname + canonical.search + canonical.hash
  return { page: 'layout-sandbox', canonicalUrl: canonicalUrl === currentUrl ? null : canonicalUrl }
}

export function normalizeProductionLocation(location: Location, history: History): ProductionPage {
  const route = resolveProductionRoute(new URL(location.href))
  if (route.canonicalUrl !== null) history.replaceState(history.state, '', route.canonicalUrl)
  return route.page
}
