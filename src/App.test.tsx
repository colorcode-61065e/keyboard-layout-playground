// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'
import { LanguageProvider } from './shared/i18n/LanguageProvider'
import { appI18n } from './shared/i18n/i18n'
import { normalizeProductionLocation } from './app/productionRouting'

function renderRoute(route: string) {
  window.history.replaceState(null, '', route)
  const page = normalizeProductionLocation(window.location, window.history)
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(<LanguageProvider initialLocale="en"><App page={page} /></LanguageProvider>)
  return host
}

afterEach(async () => {
  window.history.replaceState(null, '', '/')
  await appI18n.changeLanguage('en')
})

describe('production entry', () => {
  it.each(['/', '/apps/klp', '/apps/klp/', '/layout-playground', '/layout-playground/', '/layout-sandbox', '/unknown', '/?editor'])('renders only the Production Editor at the canonical URL for %s', route => {
    const host = renderRoute(route)
    expect(window.location.pathname + window.location.search).toBe('/')
    expect(host.querySelector('.layout-editor-page')).not.toBeNull()
    expect(host.querySelector('.editor-page-title')?.textContent).toContain('indiviJewel Box')
    expect(host.querySelector('.showcase-nav')).toBeNull()
    expect(host.querySelector('.app-common-header')).toBeNull()
    expect(host.querySelector('.visual-design-showcase')).toBeNull()
    expect(host.querySelector('.showcase')).toBeNull()
    // The language select lives in the site navigation, beside GitHub, not in the Playground's own controls.
    expect(host.querySelectorAll('.app-language-select select')).toHaveLength(1)
    expect(host.querySelector('.site-nav .site-nav-trailing .app-language-select select')).not.toBeNull()
    expect(host.querySelector('.site-nav .site-nav-trailing .app-language-select + .site-nav-external')).not.toBeNull()
  })

  it.each([
    ['/', '/', 'brand'],
    ['/guide', '/guide', 'guide'],
    ['/apps/klp/guide', '/guide', 'guide'],
    ['/toml-editor', '/toml-editor', 'editor'],
  ] as const)('links the page at %s to the Playground, the guide, the TOML editor and the repository, marking itself', (route, path, current) => {
    const host = renderRoute(route)
    expect(window.location.pathname).toBe(path)
    const nav = host.querySelector('.site-nav nav')!
    expect(nav.querySelector('.site-nav-brand')?.textContent).toBe('Keyboard Layout Playground')
    expect([...nav.querySelectorAll('a')].map(link => [link.getAttribute('href'), link.textContent])).toEqual([
      ['/', 'Playground'],
      ['/guide', 'TOML Guide'],
      ['/toml-editor', 'TOML Editor'],
      ['https://github.com/colorcode-61065e/keyboard-layout-playground', 'GitHub'],
    ])
    expect(nav.querySelector('a[href="/"]')?.getAttribute('aria-current')).toBe(current === 'brand' ? 'page' : null)
    // On a narrow PC, GitHub shows only its icon, its name then in the bubble.
    const github = nav.querySelector('.site-nav-external')!
    expect(github.getAttribute('aria-label')).toBe('GitHub')
    expect(github.querySelector('[data-collapsible-label]')?.textContent).toBe('GitHub')
    // The GitHub mark stands in for "GitHub ↗" when only an icon fits.
    expect(github.querySelector('svg.site-nav-github-mark')?.getAttribute('aria-hidden')).toBe('true')
    expect(github.textContent).toBe('GitHub')
    expect(nav.querySelector('a[href="/guide"]')?.getAttribute('aria-current')).toBe(current === 'guide' ? 'page' : null)
    expect(nav.querySelector('a[href="/toml-editor"]')?.getAttribute('aria-current')).toBe(current === 'editor' ? 'page' : null)
    // One language select per page, in the navigation, whichever page it is.
    expect(host.querySelectorAll('.app-language-select select')).toHaveLength(1)
    expect(nav.querySelector('.site-nav-trailing .app-language-select select')).not.toBeNull()
  })

  it('shows the Japanese navigation', async () => {
    await appI18n.changeLanguage('ja')
    const host = document.createElement('div')
    host.innerHTML = renderToStaticMarkup(<LanguageProvider initialLocale="ja"><App page="toml-guide" /></LanguageProvider>)
    expect(host.querySelector('.site-nav a[href="/guide"]')?.textContent).toBe('TOMLガイド')
  })
})
