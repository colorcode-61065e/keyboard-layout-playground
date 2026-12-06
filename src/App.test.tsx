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
  it.each(['/layout-playground', '/layout-sandbox', '/', '/?editor', '/?showcase=visual-design', '/?showcase=io', '/unknown'])('renders only the Production Editor at the canonical URL for %s', route => {
    const host = renderRoute(route)
    expect(window.location.pathname + window.location.search).toBe('/layout-playground')
    expect(host.querySelector('.layout-editor-page')).not.toBeNull()
    expect(host.querySelector('.editor-page-title')?.textContent).toContain('indiviJewel Box')
    expect(host.querySelector('.showcase-nav')).toBeNull()
    expect(host.querySelector('.app-common-header')).toBeNull()
    expect(host.querySelector('.visual-design-showcase')).toBeNull()
    expect(host.querySelector('.showcase')).toBeNull()
    expect(host.querySelectorAll('.app-language-select select')).toHaveLength(1)
    expect(host.querySelector('.editor-utility-row .editor-utility-trailing .app-language-select select')).not.toBeNull()
  })
})
