// The production pages, in one place for the app, the build (vite.config.ts) and the tests. Plain data with no
// DOM, so that the build configuration can read it too.

interface ProductionPageDefinition {
  readonly path: string
  readonly title: string
  /** The page's HTML, served at its path (Cloudflare serves /guide from guide.html), and the script it loads. */
  readonly html: string
  readonly entry: string
}

/**
 * Every implemented page. Each has its own HTML and entry, which load only that page's code; adding a page means
 * adding both (a test checks them) and a component in App.tsx for the development app.
 */
export const PRODUCTION_PAGES = {
  'layout-sandbox': { path: '/', title: 'Keyboard Layout Playground', html: 'index.html', entry: 'src/main.tsx' },
  'toml-guide': { path: '/guide', title: 'KLP TOML Guide — Keyboard Layout Playground', html: 'guide.html', entry: 'src/entries/toml-guide.tsx' },
  'toml-editor': { path: '/toml-editor', title: 'KLP TOML Editor — Keyboard Layout Playground', html: 'toml-editor.html', entry: 'src/entries/toml-editor.tsx' },
} as const satisfies Record<string, ProductionPageDefinition>

export type ProductionPage = keyof typeof PRODUCTION_PAGES

export const PRODUCTION_PAGE_IDS = Object.keys(PRODUCTION_PAGES) as ProductionPage[]

// Paths a page was published at before it moved. They are rewritten to the page's current path,
// keeping the query and the hash (the guide's #toml= handoff included). The /apps/klp paths are
// from the time the Playground was a page of the indiviJewel Box site; links to them are
// redirected to this origin with the path kept.
export const LEGACY_PATHS: Readonly<Record<string, ProductionPage>> = {
  '/apps/klp': 'layout-sandbox',
  '/apps/klp/guide': 'toml-guide',
  '/layout-sandbox': 'layout-sandbox',
  '/layout-playground': 'layout-sandbox',
  '/toml-guide': 'toml-guide',
}

/** Unimplemented paths open this page; the server answers them with its HTML (index.html). */
export const FALLBACK_PAGE: ProductionPage = 'layout-sandbox'

/**
 * The rules of public _redirects, made by the build from LEGACY_PATHS: an earlier path of a page other than the
 * fallback, with and without its trailing slash, shows that page's HTML (status 200: the URL stays, and the page
 * then rewrites it to its current path with the query and the hash). Other earlier paths need no rule: the server
 * answers them with the fallback's HTML, which is their page.
 */
export function legacyRewrites(): readonly (readonly [from: string, to: string])[] {
  return Object.entries(LEGACY_PATHS)
    .filter(([, page]) => PRODUCTION_PAGES[page].html !== PRODUCTION_PAGES[FALLBACK_PAGE].html)
    .flatMap(([from, page]) => [[from, PRODUCTION_PAGES[page].path] as const, [from + '/', PRODUCTION_PAGES[page].path] as const])
}

/** The _redirects file (Cloudflare Workers static assets): legacyRewrites as status-200 rules. */
export function redirectsFile(): string {
  return ['# Made by the build from LEGACY_PATHS (src/app/productionPages.ts). Earlier paths of a page show its HTML.',
    ...legacyRewrites().map(([from, to]) => `${from} ${to} 200`), ''].join('\n')
}
