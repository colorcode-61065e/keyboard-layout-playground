// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeProductionLocation, resolveProductionRoute } from './productionRouting'

afterEach(() => {
  window.history.replaceState(null, '', '/')
  vi.restoreAllMocks()
})

describe('Production routing', () => {
  it.each([
    ['/layout-playground', null],
    ['/', '/layout-playground'],
    ['/?editor', '/layout-playground'],
    ['/?showcase=visual-design', '/layout-playground'],
    ['/?showcase=io', '/layout-playground'],
    ['/unknown', '/layout-playground'],
    ['/layout-playground?editor&showcase=io&future=1', '/layout-playground?future=1'],
    ['/layout-playground?future=1', null],
    ['/layout-playground?future=hello%20world', null],
  ] as const)('resolves %s to the editor with canonical URL %s', (path, canonicalUrl) => {
    const route = resolveProductionRoute(new URL(path, 'http://localhost:4173'))
    expect(route).toEqual({ page: 'layout-sandbox', canonicalUrl })
  })

  it.each([
    ['/toml-guide', null],
    ['/toml-guide?editor#rows', '/toml-guide#rows'],
    ['/toml-guide/', '/layout-playground'],
  ] as const)('resolves %s with canonical URL %s', (path, canonicalUrl) => {
    const route = resolveProductionRoute(new URL(path, 'http://localhost:4173'))
    expect(route.canonicalUrl).toBe(canonicalUrl)
    expect(route.page).toBe(canonicalUrl === '/layout-playground' ? 'layout-sandbox' : 'toml-guide')
  })

  it.each([
    ['/layout-sandbox', '/layout-playground'],
    ['/layout-sandbox?future=1#toml=version%20%3D%201', '/layout-playground?future=1#toml=version%20%3D%201'],
    ['/layout-sandbox?editor&x=1#rows', '/layout-playground?x=1#rows'],
  ] as const)('moves the former path %s to %s with its query and hash', (path, canonicalUrl) => {
    expect(resolveProductionRoute(new URL(path, 'http://localhost:4173'))).toEqual({ page: 'layout-sandbox', canonicalUrl })
  })

  it('replaces the URL once without adding history or causing a canonicalization loop', () => {
    window.history.replaceState({ marker: true }, '', '/?editor')
    const replace = vi.spyOn(window.history, 'replaceState')
    expect(normalizeProductionLocation(window.location, window.history)).toBe('layout-sandbox')
    expect(window.location.pathname + window.location.search).toBe('/layout-playground')
    expect(window.history.state).toEqual({ marker: true })
    expect(replace).toHaveBeenCalledTimes(1)
    expect(normalizeProductionLocation(window.location, window.history)).toBe('layout-sandbox')
    expect(replace).toHaveBeenCalledTimes(1)
  })
})
