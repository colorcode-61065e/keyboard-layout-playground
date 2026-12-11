// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../DevelopmentApp'
import { LanguageProvider } from '../shared/i18n/LanguageProvider'
import { appI18n } from '../shared/i18n/i18n'

function renderRoute(locale: 'en' | 'ja') {
  window.history.replaceState(null, '', '/?showcase=visual-design')
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(<LanguageProvider initialLocale={locale}><App /></LanguageProvider>)
  return host
}

afterEach(async () => {
  window.history.replaceState(null, '', '/')
  await appI18n.changeLanguage('en')
})

describe('Phase 15D-A visual design route', () => {
  it.each([
    ['en', 'Phase 15D Visual Design', 'Concept', 'Canvas HUD specimen'],
    ['ja', 'Phase 15D ビジュアル', 'コンセプト', 'Canvas HUD見本'],
  ] as const)('renders all specimens and navigation in %s', async (locale, navLabel, first, last) => {
    await appI18n.changeLanguage(locale)
    const host = renderRoute(locale)
    expect(host.querySelector('.app-common-header .app-language-select select')).not.toBeNull()
    const nav = host.querySelector<HTMLAnchorElement>('a[href="/?showcase=visual-design"]')
    expect(nav?.textContent).toBe(navLabel)
    expect(nav?.getAttribute('aria-current')).toBe('page')
    expect(host.querySelector('a[href="/?showcase=baseline"]')?.hasAttribute('aria-current')).toBe(false)
    const sections = host.querySelectorAll('.visual-design-showcase > section')
    expect(sections).toHaveLength(17)
    expect(sections[0].querySelector('h2')?.textContent).toBe(first)
    expect(sections[1].querySelector('h2')?.textContent).toBe(locale === 'ja' ? '変形モードのボタン比較' : 'Transform mode control comparison')
    expect(sections[16].querySelector('h2')?.textContent).toBe(last)
    expect(sections[4].querySelector('h2')?.textContent).toBe(locale === 'ja' ? 'アクセントカラー比較' : 'Accent color comparison')
    const current = host.querySelector('.vds-transform-card[data-variant="current"]')!
    const joined = host.querySelector('.vds-transform-card[data-variant="joined"]')!
    expect(current.querySelector('h3')?.textContent).toContain('Current 15D-C')
    expect(joined.querySelector('h3')?.textContent).toContain('Joined segmented')
    expect(current.querySelector('.vds-transform-decision')?.textContent).toBe(locale === 'ja' ? '比較履歴' : 'Previous')
    expect(joined.querySelector('.vds-transform-adopted')?.textContent).toBe(locale === 'ja' ? '採用' : 'Adopted')
    for (const variant of [current, joined]) {
      const buttons = variant.querySelectorAll<HTMLButtonElement>('.vds-transform-mode button')
      expect([...buttons].map(button => button.textContent)).toEqual(locale === 'ja' ? ['サイズ変更', '回転'] : ['Resize', 'Rotate'])
      expect([...buttons].map(button => button.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
      expect(variant.querySelector('.vds-transform-fine-toggle')?.textContent).toBe(locale === 'ja' ? '詳細調整' : 'Fine controls')
    }
    expect(host.querySelectorAll('.vds-swatch')).toHaveLength(23)
    expect(host.querySelectorAll('.vds-icon-item')).toHaveLength(12)
    expect(host.querySelectorAll('.vds-card')).toHaveLength(4)
    const colorSpecimen = host.querySelector('.vds-color-picker-specimen')!
    expect(colorSpecimen.querySelector('button[aria-haspopup="dialog"]')?.getAttribute('aria-label'))
      .toBe(locale === 'ja' ? '共通カラーピッカーを開く' : 'Open shared color picker')
    expect(colorSpecimen.textContent).toContain('#9958BD')
    expect(host.querySelectorAll('.vds-alert')).toHaveLength(2)
    expect(host.querySelector('.vds-dialog-shell header')).not.toBeNull()
    expect(host.querySelector('.vds-hud .vds-fine')).not.toBeNull()
    expect(host.querySelectorAll('.vds-hud .vds-segmented button')).toHaveLength(2)
    expect(host.querySelector('.vds-hud-scene')?.textContent).toContain(locale === 'ja' ? 'スマホ縦画面の外側HUDは40px' : 'Mobile portrait chrome: 40px')
    const mobileMulti = host.querySelector('.vds-hud-mobile-reference')!
    const mobileButtons = mobileMulti.querySelectorAll<HTMLButtonElement>('.vds-mobile-multi button')
    expect(mobileButtons).toHaveLength(2)
    expect([...mobileButtons].map(button => button.getAttribute('aria-label'))).toEqual(locale === 'ja'
      ? ['キーを個別に回転', '選択範囲を回転'] : ['Rotate keys individually', 'Rotate selection'])
    expect([...mobileButtons].map(button => [...button.querySelectorAll('span span')].map(line => line.textContent))).toEqual(locale === 'ja'
      ? [['キーを個別に', '回転'], ['選択範囲を', '回転']] : [['Rotate keys', 'individually'], ['Rotate', 'selection']])
    expect([...mobileButtons].every(button => button.querySelector('span[aria-hidden="true"]'))).toBe(true)
    expect(host.querySelectorAll('details')).toHaveLength(3)
    expect(host.querySelectorAll('details[open]')).toHaveLength(1)
    const status = host.querySelector('.vds-status')?.textContent
    expect(status).toContain(locale === 'ja' ? '15D-A / B / C 承認済み' : '15D-A / B / C approved')
    expect(status).toContain(locale === 'ja' ? 'Phase 15D 完了' : 'Phase 15D complete')
    expect(status).toContain(locale === 'ja' ? 'Joined segmented 採用' : 'Joined segmented adopted')
    expect(status).not.toContain(locale === 'ja' ? 'ユーザー確認待ち' : 'awaiting user review')
    expect(host.querySelector('.visual-design-showcase')?.textContent).not.toContain(locale === 'ja' ? '15D-Bはユーザー確認待ち' : '15D-B awaits user review')
    expect(host.querySelector('.vds-tooltip[role="tooltip"]')).not.toBeNull()
    expect(host.querySelector('.vds-current-blue')).not.toBeNull()
    expect(host.querySelector('.vds-candidate-selected')).not.toBeNull()
    const candidates = host.querySelectorAll<HTMLElement>('.vds-accent-card')
    expect([...candidates].map(item => item.dataset.accentId)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
    const adopted = host.querySelectorAll<HTMLElement>('.vds-accent-card[data-adopted="true"]')
    expect(adopted).toHaveLength(1)
    expect(adopted[0].dataset.accentId).toBe('g')
    expect(adopted[0].querySelector('.vds-accent-adopted')?.textContent).toBe(locale === 'ja' ? '採用: G ベリー寄り／中間' : 'Selected: G Berry Middle')
    for (const candidate of [...candidates].slice(4)) {
      expect(candidate.querySelector('.vds-accent-impression')?.textContent).toBeTruthy()
    }
    for (const candidate of candidates) {
      expect(candidate.querySelectorAll('.vds-accent-swatches > div')).toHaveLength(6)
      expect(candidate.querySelector('.vds-review-primary')).not.toBeNull()
      expect(candidate.querySelector('.vds-review-secondary')).not.toBeNull()
      expect(candidate.querySelector('.vds-review-selected-tab')).not.toBeNull()
      expect(candidate.querySelector('.vds-review-selected-card input:checked')).not.toBeNull()
      expect(candidate.querySelectorAll('.vds-review-focus')).toHaveLength(2)
      expect(candidate.querySelector('.vds-review-hud[aria-pressed="true"]')).not.toBeNull()
      expect(candidate.querySelector('.vds-accent-utility a')).not.toBeNull()
      expect(candidate.querySelector('.vds-review-warning')).not.toBeNull()
      expect(candidate.querySelector('.vds-review-danger')).not.toBeNull()
      expect(candidate.querySelectorAll('.vds-accent-contrast dd')).toHaveLength(5)
      for (const property of ['main', 'hover', 'active', 'soft', 'soft-hover', 'text', 'focus']) {
        expect(candidate.style.getPropertyValue(`--vds-review-${property}`)).toMatch(/^#[\dA-F]{6}$/)
      }
    }
  })

  it('uses native controls, named icon buttons, and selected semantics', async () => {
    await appI18n.changeLanguage('en')
    const host = renderRoute('en')
    expect(host.querySelectorAll('.vds-button.vds-primary')).toHaveLength(5)
    expect(host.querySelector('.vds-button.vds-danger')).not.toBeNull()
    expect(host.querySelector('.vds-button[aria-pressed="true"]')).not.toBeNull()
    expect(host.querySelectorAll('.vds-form-grid input[aria-invalid="true"]')).toHaveLength(1)
    expect(host.querySelector('.vds-form-grid input[readonly]')).not.toBeNull()
    expect(host.querySelector('.vds-form-grid input[disabled]')).not.toBeNull()
    expect(host.querySelector('.vds-form-grid select')).not.toBeNull()
    expect(host.querySelector('.vds-form-grid textarea')).not.toBeNull()
    expect(host.querySelector('.vds-form-grid input[type="checkbox"]')).not.toBeNull()
    expect(host.querySelector('.vds-form-grid input[type="radio"]')).not.toBeNull()
    expect(host.querySelectorAll('[role="tablist"] [role="tab"]')).toHaveLength(3)
    expect(host.querySelectorAll('[role="tab"][aria-selected="true"]')).toHaveLength(1)
    expect(host.querySelector('[role="tab"].vds-tab-focus-reference')).not.toBeNull()
    expect(host.querySelector('[role="tabpanel"][aria-labelledby]')).not.toBeNull()
    for (const button of host.querySelectorAll<HTMLButtonElement>('.vds-icon-button')) {
      expect(button.getAttribute('aria-label')).toBeTruthy()
      expect(button.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    }
  })

  it('preserves the review structure on locale switch and supports tab keyboard navigation', async () => {
    await appI18n.changeLanguage('ja')
    window.history.replaceState(null, '', '/?showcase=visual-design')
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    try {
      await act(async () => root.render(<LanguageProvider initialLocale="ja"><App /></LanguageProvider>))
      const select = host.querySelector<HTMLSelectElement>('.app-language-select select')!
      await act(async () => {
        select.value = 'en'
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })
      expect(host.querySelectorAll('.visual-design-showcase > section')).toHaveLength(17)
      expect(host.querySelector('.vds-form-grid input')?.getAttribute('value')).toBe('Keyboard layout')
      const joinedRotate = host.querySelector<HTMLButtonElement>('.vds-transform-joined button:last-child')!
      await act(async () => joinedRotate.click())
      for (const variant of host.querySelectorAll('.vds-transform-mode')) {
        expect(variant.querySelector('button:first-child')?.getAttribute('aria-pressed')).toBe('false')
        expect(variant.querySelector('button:last-child')?.getAttribute('aria-pressed')).toBe('true')
      }
      const first = host.querySelector<HTMLButtonElement>('#vds-tab-0')!
      await act(async () => first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })))
      expect(host.querySelector('#vds-tab-1')?.getAttribute('aria-selected')).toBe('true')
      expect(document.activeElement?.id).toBe('vds-tab-1')
    } finally {
      await act(async () => root.unmount())
      host.remove()
    }
  })

  it('adopts Amethyst globally while keeping A–F alternatives inside the review route', async () => {
    const tokenCss = readFileSync(resolve('src/styles/design-tokens.css'), 'utf8')
    for (const [token, hex] of Object.entries({
      accent: '#3C315B', 'accent-hover': '#2C2346', 'accent-active': '#2C2346',
      'accent-soft': '#E2DFFE', 'accent-soft-hover': '#D4CEFA', 'accent-text': '#3C315B', focus: '#6A58D6',
    })) {
      const property = token === 'focus' ? '--ij-color-focus' : `--ij-color-${token}`
      expect(tokenCss).toMatch(new RegExp(`${property}:\\s*${hex};`, 'i'))
    }
    expect(tokenCss).not.toMatch(/#67449a|#8e4585|#8062a2|#8f5e91|#8c57c8|#9f56b8/i)
    await appI18n.changeLanguage('en')
    window.history.replaceState(null, '', '/?editor')
    const editor = document.createElement('div')
    editor.innerHTML = renderToStaticMarkup(<LanguageProvider initialLocale="en"><App /></LanguageProvider>)
    expect(editor.querySelectorAll('.app-language-select select')).toHaveLength(1)
    expect(editor.querySelector('.app-common-header .app-language-select')).toBeNull()
    expect(editor.querySelector('.editor-utility-row .editor-utility-trailing .app-language-select select')).not.toBeNull()
    expect(editor.querySelector('.vds-accent-comparison')).toBeNull()
    expect(editor.querySelector('[data-accent-id]')).toBeNull()
    expect(editor.querySelector('[data-adopted]')).toBeNull()
    expect(editor.querySelector('[style*="--vds-review-"]')).toBeNull()
  })
})
