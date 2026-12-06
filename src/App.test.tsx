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
  it.each(['/apps/klp', '/apps/klp/', '/layout-playground', '/layout-playground/', '/layout-sandbox'])('renders only the Production Editor at the canonical URL for %s', route => {
    const host = renderRoute(route)
    expect(window.location.pathname + window.location.search).toBe('/apps/klp')
    expect(host.querySelector('.layout-editor-page')).not.toBeNull()
    expect(host.querySelector('.editor-page-title')?.textContent).toContain('indiviJewel Box')
    expect(host.querySelector('.showcase-nav')).toBeNull()
    expect(host.querySelector('.app-common-header')).toBeNull()
    expect(host.querySelector('.visual-design-showcase')).toBeNull()
    expect(host.querySelector('.showcase')).toBeNull()
    expect(host.querySelectorAll('.app-language-select select')).toHaveLength(1)
    expect(host.querySelector('.editor-utility-row .editor-utility-trailing .app-language-select select')).not.toBeNull()
    expect(host.querySelector('.site-nav .app-language-select')).toBeNull()
  })

  it.each([
    ['/', '/', '.site-home', 'indiviJewel Box'],
    ['/?editor', '/', '.site-home', 'indiviJewel Box'],
    ['/?showcase=visual-design', '/', '.site-home', 'indiviJewel Box'],
    ['/unknown', '/', '.site-home', 'indiviJewel Box'],
    ['/apps/klp/viewer', '/', '.site-home', 'indiviJewel Box'],
    ['/apps/death-metal-logo', '/', '.site-home', 'indiviJewel Box'],
    ['/keys', '/keys', '.site-keys', 'indiviJewel Keys'],
    ['/keys/models', '/keys/models', '.site-models', '3D Models'],
    ['/apps', '/apps', '.site-apps', 'Apps'],
    ['/keys/', '/keys', '.site-keys', 'indiviJewel Keys'],
    ['/keys/models/', '/keys/models', '.site-models', '3D Models'],
    ['/apps/', '/apps', '.site-apps', 'Apps'],
  ])('renders %s at %s with the site navigation', (route, path, selector, heading) => {
    const host = renderRoute(route)
    expect(window.location.pathname + window.location.search).toBe(path)
    expect(host.querySelector(selector)).not.toBeNull()
    expect(host.querySelector('main h1')?.textContent).toBe(heading)
    expect(host.querySelectorAll('.app-language-select select')).toHaveLength(1)
    expect(host.querySelector('.site-nav .app-language-select select')).not.toBeNull()
    expect(host.querySelector('.showcase-nav')).toBeNull()
  })

  it.each([
    ['/', '/', []],
    ['/keys', '/keys', ['/keys']],
    ['/keys/models', '/keys/models', ['/keys']],
    ['/apps', '/apps', ['/apps']],
    ['/apps/klp', '/apps/klp', ['/apps']],
    ['/apps/klp/guide', '/apps/klp/guide', ['/apps']],
  ])('links every page at %s back to the top, Keys and Apps, marking its section', (route, path, current) => {
    const host = renderRoute(route)
    expect(window.location.pathname).toBe(path)
    const nav = host.querySelector('.site-nav nav')!
    expect([...nav.querySelectorAll('a')].map(link => [link.getAttribute('href'), link.textContent]))
      .toEqual([['/', 'indiviJewel Box'], ['/keys', 'Keys'], ['/apps', 'Apps']])
    expect([...nav.querySelectorAll('.site-nav-links a[aria-current]')].map(link => link.getAttribute('href'))).toEqual(current)
    expect(nav.querySelector('.site-nav-brand')?.getAttribute('aria-current')).toBe(path === '/' ? 'page' : null)
    if (route === '/keys' || route === '/apps') expect(nav.querySelector(`a[href="${route}"]`)?.getAttribute('aria-current')).toBe('page')
    if (route === '/keys/models' || route.startsWith('/apps/')) expect(nav.querySelector('.site-nav-links a[aria-current]')?.getAttribute('aria-current')).toBe('true')
  })

  it('shows the Apps list in two groups, with the viewer and the logo maker as coming soon', () => {
    const host = renderRoute('/apps')
    const groups = [...host.querySelectorAll('.site-app-group')]
    expect(groups.map(group => group.querySelector('h2')?.textContent)).toEqual(['KLP', 'Death Metal Logo Maker'])
    const cards = groups.map(group => [...group.querySelectorAll('.site-card')].map(card => [
      card.querySelector('.site-card-title')?.firstChild?.textContent, card.getAttribute('href'),
      card.querySelector('.site-badge')?.textContent ?? null]))
    expect(cards).toEqual([
      [['Keyboard Layout Playground', '/apps/klp', null], ['KLP TOML Guide', '/apps/klp/guide', null],
        ['KLP TOML Viewer', null, 'Coming soon']],
      [['Death Metal Logo Maker', null, 'Coming soon']],
    ])
    expect(host.querySelector('a[href="/apps/klp/viewer"], a[href="/apps/death-metal-logo"]')).toBeNull()
  })

  it('shows the Japanese coming-soon label', async () => {
    await appI18n.changeLanguage('ja')
    window.history.replaceState(null, '', '/apps')
    const host = document.createElement('div')
    host.innerHTML = renderToStaticMarkup(<LanguageProvider initialLocale="ja"><App page="apps" /></LanguageProvider>)
    expect([...host.querySelectorAll('.site-badge')].map(badge => badge.textContent)).toEqual(['準備中', '準備中'])
    expect(host.querySelector('.site-app-group h2')?.textContent).toBe('KLP 関連')
  })

  it('links the top page to Keys and Apps and Keys to the 3D models', () => {
    expect([...renderRoute('/').querySelectorAll('main .site-entrances a')].map(link => link.getAttribute('href'))).toEqual(['/keys', '/apps'])
    expect(renderRoute('/keys').querySelector('main a.site-card')?.getAttribute('href')).toBe('/keys/models')
    expect(renderRoute('/keys/models').querySelector('main .site-back-link')?.getAttribute('href')).toBe('/keys')
  })
})
