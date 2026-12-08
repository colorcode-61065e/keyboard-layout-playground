// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PRODUCTION_PAGES, findProductionPage, normalizeProductionLocation, resolveProductionRoute } from './productionRouting'

afterEach(() => {
  window.history.replaceState(null, '', '/')
  vi.restoreAllMocks()
})

const resolve = (path: string) => resolveProductionRoute(new URL(path, 'http://localhost:4173'))

describe('Production routing', () => {
  it('publishes the Playground at the root, the guide at /guide and the TOML editor at /toml-editor', () => {
    expect(Object.fromEntries(Object.entries(PRODUCTION_PAGES).map(([page, { path, title }]) => [path, [page, title]]))).toEqual({
      '/': ['layout-sandbox', 'Keyboard Layout Playground'],
      '/guide': ['toml-guide', 'KLP TOML Guide — Keyboard Layout Playground'],
      '/toml-editor': ['toml-editor', 'KLP TOML Editor — Keyboard Layout Playground'],
    })
  })

  it.each([
    ['/', 'layout-sandbox'],
    ['/guide', 'toml-guide'],
    ['/toml-editor', 'toml-editor'],
  ] as const)('serves %s as %s without rewriting it', (path, page) => {
    expect(resolve(path)).toEqual({ page, canonicalUrl: null })
    expect(findProductionPage(path)).toBe(page)
  })

  it.each([
    ['/?future=1', null],
    ['/?future=hello%20world', null],
    ['/?editor&showcase=io&future=1', '/?future=1'],
    ['/guide?editor#rows', '/guide#rows'],
    ['/?editor', '/'],
    ['/?showcase=visual-design', '/'],
  ] as const)('drops Development entry keys from %s, giving %s', (path, canonicalUrl) => {
    expect(resolve(path).canonicalUrl).toBe(canonicalUrl)
  })

  it.each([
    '/unknown',
    '/apps',
    '/keys',
    '/apps/klp/viewer',
    '/apps/death-metal-logo-generator',
    '/viewer',
  ])('opens the Playground for the unimplemented path %s', path => {
    expect(resolve(path)).toEqual({ page: 'layout-sandbox', canonicalUrl: '/' })
  })

  it.each([
    ['/apps/klp', 'layout-sandbox', '/'],
    ['/apps/klp/guide', 'toml-guide', '/guide'],
    ['/layout-sandbox', 'layout-sandbox', '/'],
    ['/layout-playground', 'layout-sandbox', '/'],
    ['/toml-guide', 'toml-guide', '/guide'],
    ['/toml-editor/#toml=version%20%3D%201', 'toml-editor', '/toml-editor#toml=version%20%3D%201'],
    ['/apps/klp?future=1#toml=version%20%3D%201', 'layout-sandbox', '/?future=1#toml=version%20%3D%201'],
    ['/layout-playground?x=1#toml=version%20%3D%201%0A', 'layout-sandbox', '/?x=1#toml=version%20%3D%201%0A'],
    ['/layout-sandbox?editor&x=1#rows', 'layout-sandbox', '/?x=1#rows'],
    ['/apps/klp/guide?lang=ja#rotation-origin', 'toml-guide', '/guide?lang=ja#rotation-origin'],
  ] as const)('moves the former path %s to %s at %s with its query and hash', (path, page, canonicalUrl) => {
    expect(resolve(path)).toEqual({ page, canonicalUrl })
  })

  it.each([
    ['/guide/', 'toml-guide', '/guide'],
    ['/guide//', 'toml-guide', '/guide'],
    ['/guide/?lang=ja#rotation-origin', 'toml-guide', '/guide?lang=ja#rotation-origin'],
    ['/apps/klp/?future=1#toml=version%20%3D%201', 'layout-sandbox', '/?future=1#toml=version%20%3D%201'],
    ['/apps/klp/guide/#rows', 'toml-guide', '/guide#rows'],
    ['/layout-playground/#toml=a', 'layout-sandbox', '/#toml=a'],
  ] as const)('drops the trailing slash of %s and serves %s at %s with its query and hash', (path, page, canonicalUrl) => {
    expect(resolve(path)).toEqual({ page, canonicalUrl })
  })

  it('serves the Playground at / without treating it as a trailing slash, and folds // into it', () => {
    expect(resolve('/?x=1#a')).toEqual({ page: 'layout-sandbox', canonicalUrl: null })
    // A relative '//' would be read as a protocol-relative URL, so give the whole address.
    expect(resolveProductionRoute(new URL('http://localhost:4173//?x=1#a'))).toEqual({ page: 'layout-sandbox', canonicalUrl: '/?x=1#a' })
  })

  it('replaces the URL once without adding history or causing a canonicalization loop', () => {
    window.history.replaceState({ marker: true }, '', '/layout-playground?editor#toml=a')
    const replace = vi.spyOn(window.history, 'replaceState')
    expect(normalizeProductionLocation(window.location, window.history)).toBe('layout-sandbox')
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/#toml=a')
    expect(window.history.state).toEqual({ marker: true })
    expect(replace).toHaveBeenCalledTimes(1)
    expect(normalizeProductionLocation(window.location, window.history)).toBe('layout-sandbox')
    expect(replace).toHaveBeenCalledTimes(1)
  })
})
