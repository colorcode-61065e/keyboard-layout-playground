// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeProductionLocation, resolveProductionRoute } from './productionRouting'

afterEach(() => {
  window.history.replaceState(null, '', '/')
  vi.restoreAllMocks()
})

describe('Production routing', () => {
  it.each([
    ['/layout-sandbox', null],
    ['/', '/layout-sandbox'],
    ['/?editor', '/layout-sandbox'],
    ['/?showcase=visual-design', '/layout-sandbox'],
    ['/?showcase=io', '/layout-sandbox'],
    ['/unknown', '/layout-sandbox'],
    ['/layout-sandbox?editor&showcase=io&future=1', '/layout-sandbox?future=1'],
    ['/layout-sandbox?future=1', null],
    ['/layout-sandbox?future=hello%20world', null],
  ] as const)('resolves %s to the editor with canonical URL %s', (path, canonicalUrl) => {
    const route = resolveProductionRoute(new URL(path, 'http://localhost:4173'))
    expect(route).toEqual({ page: 'layout-sandbox', canonicalUrl })
  })

  it.each([
    ['/toml-guide', null],
    ['/toml-guide?editor#rows', '/toml-guide#rows'],
    ['/toml-guide/', '/layout-sandbox'],
  ] as const)('resolves %s with canonical URL %s', (path, canonicalUrl) => {
    const route = resolveProductionRoute(new URL(path, 'http://localhost:4173'))
    expect(route.canonicalUrl).toBe(canonicalUrl)
    expect(route.page).toBe(canonicalUrl === '/layout-sandbox' ? 'layout-sandbox' : 'toml-guide')
  })

  it('replaces the URL once without adding history or causing a canonicalization loop', () => {
    window.history.replaceState({ marker: true }, '', '/?editor')
    const replace = vi.spyOn(window.history, 'replaceState')
    expect(normalizeProductionLocation(window.location, window.history)).toBe('layout-sandbox')
    expect(window.location.pathname + window.location.search).toBe('/layout-sandbox')
    expect(window.history.state).toEqual({ marker: true })
    expect(replace).toHaveBeenCalledTimes(1)
    expect(normalizeProductionLocation(window.location, window.history)).toBe('layout-sandbox')
    expect(replace).toHaveBeenCalledTimes(1)
  })
})
