// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import DevelopmentApp from './DevelopmentApp'
import { LanguageProvider } from './shared/i18n/LanguageProvider'
import { appI18n } from './shared/i18n/i18n'

function renderRoute(route: string) {
  window.history.replaceState(null, '', route)
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(<LanguageProvider initialLocale="en"><DevelopmentApp /></LanguageProvider>)
  return host
}

afterEach(async () => {
  window.history.replaceState(null, '', '/')
  await appI18n.changeLanguage('en')
})

describe('development entry', () => {
  it.each([
    ['/?showcase=baseline', '.showcase', '/?showcase=baseline'],
    ['/?editor', '.layout-editor-page', '/?editor'],
    ['/?showcase=viewport', '.viewport-showcase', '/?showcase=viewport'],
    ['/?showcase=visual-design', '.visual-design-showcase', '/?showcase=visual-design'],
  ] as const)('keeps routing %s to %s', (route, contentSelector, currentHref) => {
    const host = renderRoute(route)
    expect(host.querySelector(contentSelector)).not.toBeNull()
    const navigation = host.querySelector('.app-common-header .showcase-nav')
    expect(navigation).not.toBeNull()
    expect(navigation?.querySelector(`a[href="${currentHref}"]`)?.getAttribute('aria-current')).toBe('page')
  })

  it.each(['/', '/keys', '/apps/klp/guide'])('shows the Production page at %s without the Showcase navigation', route => {
    const host = renderRoute(route)
    expect(host.querySelector('.site-nav')).not.toBeNull()
    expect(host.querySelector('.showcase-nav')).toBeNull()
  })

  it('keeps every established Showcase navigation target', () => {
    const host = renderRoute('/?editor')
    expect([...host.querySelectorAll<HTMLAnchorElement>('.showcase-nav a')].map(link => link.getAttribute('href'))).toEqual([
      '/?editor',
      '/?showcase=i18n',
      '/?showcase=image-export',
      '/?showcase=touch',
      '/?showcase=visual-design',
      '/?showcase=io',
      '/?showcase=lifecycle',
      '/?showcase=settings',
      '/?showcase=baseline',
      '/?showcase=viewport',
      '/?showcase=selection',
      '/?showcase=move',
      '/?showcase=transform',
      '/?showcase=property',
      '/?showcase=legend',
      '/?showcase=entities',
    ])
  })
})
