// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PRODUCTION_PAGES, findProductionPage, normalizeProductionLocation, resolveProductionRoute } from './productionRouting'

afterEach(() => {
  window.history.replaceState(null, '', '/')
  vi.restoreAllMocks()
})

const resolve = (path: string) => resolveProductionRoute(new URL(path, 'http://localhost:4173'))

describe('Production routing', () => {
  it('publishes the site structure with the shared title format', () => {
    expect(Object.fromEntries(Object.entries(PRODUCTION_PAGES).map(([page, { path, title }]) => [path, [page, title]]))).toEqual({
      '/': ['home', 'indiviJewel Box'],
      '/keys': ['keys', 'indiviJewel Box — indiviJewel Keys'],
      '/keys/models': ['keys-models', 'indiviJewel Box — 3D Models'],
      '/apps': ['apps', 'indiviJewel Box — Apps'],
      '/apps/klp': ['layout-sandbox', 'indiviJewel Box — Keyboard Layout Playground'],
      '/apps/klp/guide': ['toml-guide', 'indiviJewel Box — KLP TOML Guide'],
      '/apps/death-metal-logo-generator': ['death-metal-logo-generator', 'indiviJewel Box — Death Metal Logo Generator'],
    })
  })

  it.each([
    ['/', 'home'],
    ['/keys', 'keys'],
    ['/keys/models', 'keys-models'],
    ['/apps', 'apps'],
    ['/apps/klp', 'layout-sandbox'],
    ['/apps/klp/guide', 'toml-guide'],
    ['/apps/death-metal-logo-generator', 'death-metal-logo-generator'],
  ] as const)('serves %s as %s without rewriting it', (path, page) => {
    expect(resolve(path)).toEqual({ page, canonicalUrl: null })
    expect(findProductionPage(path)).toBe(page)
  })

  it.each([
    ['/apps/klp?future=1', null],
    ['/apps/klp?future=hello%20world', null],
    ['/apps/klp?editor&showcase=io&future=1', '/apps/klp?future=1'],
    ['/apps/klp/guide?editor#rows', '/apps/klp/guide#rows'],
    ['/?editor', '/'],
    ['/?showcase=visual-design', '/'],
    ['/?showcase=io', '/'],
  ] as const)('drops Development entry keys from %s, giving %s', (path, canonicalUrl) => {
    expect(resolve(path).canonicalUrl).toBe(canonicalUrl)
  })

  it.each([
    '/unknown',
    '/apps/klp/viewer',
    '/apps/death-metal-logo',
    '/apps/klp/viewer/',
    '/toml-editor',
    '/toml-editor/',
  ])('opens the top page for the unimplemented path %s', path => {
    expect(resolve(path)).toEqual({ page: 'home', canonicalUrl: '/' })
  })

  it.each([
    ['/layout-sandbox', 'layout-sandbox', '/apps/klp'],
    ['/layout-playground', 'layout-sandbox', '/apps/klp'],
    ['/toml-guide', 'toml-guide', '/apps/klp/guide'],
    ['/layout-sandbox?future=1#toml=version%20%3D%201', 'layout-sandbox', '/apps/klp?future=1#toml=version%20%3D%201'],
    ['/layout-playground?x=1#toml=version%20%3D%201%0A', 'layout-sandbox', '/apps/klp?x=1#toml=version%20%3D%201%0A'],
    ['/layout-sandbox?editor&x=1#rows', 'layout-sandbox', '/apps/klp?x=1#rows'],
    ['/toml-guide?lang=ja#rotation-origin', 'toml-guide', '/apps/klp/guide?lang=ja#rotation-origin'],
  ] as const)('moves the former path %s to %s at %s with its query and hash', (path, page, canonicalUrl) => {
    expect(resolve(path)).toEqual({ page, canonicalUrl })
  })

  it.each([
    ['/keys/', 'keys', '/keys'],
    ['/keys/models/', 'keys-models', '/keys/models'],
    ['/apps/', 'apps', '/apps'],
    ['/apps/klp/', 'layout-sandbox', '/apps/klp'],
    ['/apps/klp/guide/', 'toml-guide', '/apps/klp/guide'],
    ['/apps/klp//', 'layout-sandbox', '/apps/klp'],
    ['/apps/klp/?future=1#toml=version%20%3D%201', 'layout-sandbox', '/apps/klp?future=1#toml=version%20%3D%201'],
    ['/apps/klp/guide/?lang=ja#rotation-origin', 'toml-guide', '/apps/klp/guide?lang=ja#rotation-origin'],
    ['/keys/?editor&x=1#works', 'keys', '/keys?x=1#works'],
    ['/layout-playground/#toml=a', 'layout-sandbox', '/apps/klp#toml=a'],
    ['/toml-guide/#rows', 'toml-guide', '/apps/klp/guide#rows'],
  ] as const)('drops the trailing slash of %s and serves %s at %s with its query and hash', (path, page, canonicalUrl) => {
    expect(resolve(path)).toEqual({ page, canonicalUrl })
  })

  it('serves the top page at / without treating it as a trailing slash, and folds // into it', () => {
    expect(resolve('/?x=1#a')).toEqual({ page: 'home', canonicalUrl: null })
    // A relative '//' would be read as a protocol-relative URL, so give the whole address.
    expect(resolveProductionRoute(new URL('http://localhost:4173//?x=1#a'))).toEqual({ page: 'home', canonicalUrl: '/?x=1#a' })
  })

  it('replaces the URL once without adding history or causing a canonicalization loop', () => {
    window.history.replaceState({ marker: true }, '', '/layout-playground?editor#toml=a')
    const replace = vi.spyOn(window.history, 'replaceState')
    expect(normalizeProductionLocation(window.location, window.history)).toBe('layout-sandbox')
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/apps/klp#toml=a')
    expect(window.history.state).toEqual({ marker: true })
    expect(replace).toHaveBeenCalledTimes(1)
    expect(normalizeProductionLocation(window.location, window.history)).toBe('layout-sandbox')
    expect(replace).toHaveBeenCalledTimes(1)
  })
})
