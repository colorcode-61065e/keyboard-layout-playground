// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appI18n } from '../shared/i18n/i18n'
import { wholeText } from '../shared/ui/wholeText'
import { tomlHandoffUrl } from '../shared/tomlHandoff'
import { createInitialLayout } from '../features/layout-editor/editor/initialLayout'
import { readEditorSessionRecovery, writeEditorSessionRecovery } from './editorSessionRecovery'
import { LayoutEditorPage } from './LayoutEditorPage'

afterEach(async () => { await appI18n.changeLanguage('en') })

it.each([
  ['ja', 'kiyuのXプロフィール',
    ['キーボードレイアウトを自由に試しながら、作成・編集できるページです。', 'PC・スマートフォンのどちらからでも操作できます。'],
    ['「ファイル」のメニューから、テンプレートを使って新しいレイアウトを作成できます。', 'キャンバス上のキーを直接選択して、位置の調整や回転ができます。さらに細かな編集は「詳細」から行えます。',
      '作成したレイアウトは、KLE JSONをはじめ、KLP TOML、PNG画像、SVG画像、原寸で印刷できるPDFとして書き出し（保存）できます。', '「詳細」の設定タブでは、グリッドサイズや印字フォントなど、編集環境の設定を変更できます。',
      'KLP TOMLの書き方はTOMLガイドで紹介しています。',
      'Keyboard Layout Playgroundへのご意見・ご要望がありましたら、フィードバックフォームからお知らせください。'],
    '新規作成', 'テンプレートから新規作成…', 'フィードバックフォーム',
    'https://docs.google.com/forms/d/e/1FAIpQLSeDshS5aq7DSN7V9MySteTbAzmjWxIZHg2tlpduuZX40bnycw/viewform'],
  ['en', 'kiyu on X',
    ['Experiment with, create, and edit keyboard layouts freely.', 'You can use this page on both desktop computers and smartphones.'],
    ['Use the File menu to create a new layout from a template.', 'Select keys directly on the canvas to adjust their position or rotate them. Use Details for more precise editing.',
      'Export (save) your layout as KLE JSON, KLP TOML, a PNG image, an SVG image, or a PDF to print at actual size.', 'In the Settings tab under Details, you can change the grid spacing, legend font, and other editing settings.',
      'To write layouts as text, see the KLP TOML guide.',
      'Have feedback or suggestions for Keyboard Layout Playground? Let us know through the feedback form.'],
    'New', 'New from template…', 'feedback form',
    'https://docs.google.com/forms/d/e/1FAIpQLScp5xNXMTeG0vSNpdAsrkqkQ1cKYl6TA4pO7ylRjnG8G9jL5w/viewform'],
] as const)('shows the same two-line page heading, fixed brand credit, and workflow intro in %s', async (locale, linkName, lead, bullets, newLabel, templateLabel, feedbackLinkText, feedbackUrl) => {
  await appI18n.changeLanguage(locale)
  const page = document.createElement('div')
  page.innerHTML = renderToStaticMarkup(<LayoutEditorPage />)
  const heading = page.querySelector<HTMLHeadingElement>('.editor-page-title')!
  expect(heading.tagName).toBe('H1')
  expect(heading.getAttribute('aria-label')).toBe('indiviJewel Box by kiyu Keyboard Layout Playground')
  expect(heading.querySelector('.editor-page-brand')?.textContent).toBe('indiviJewel Box')
  expect(heading.querySelector('.editor-page-credit')?.textContent).toBe('by kiyu')
  const creditLink = heading.querySelector('.editor-page-credit a')!
  expect(heading.querySelectorAll('a')).toHaveLength(1)
  expect(creditLink.textContent).toBe('kiyu')
  expect(creditLink.getAttribute('href')).toBe('https://x.com/CC_61065E')
  expect(creditLink.getAttribute('target')).toBe('_blank')
  expect(creditLink.getAttribute('rel')).toContain('noopener')
  expect(creditLink.getAttribute('rel')).toContain('noreferrer')
  expect(creditLink.getAttribute('aria-label')).toBe(linkName)
  expect(heading.querySelector('.editor-page-name')?.textContent).toBe('Keyboard Layout Playground')
  const intro = page.querySelector('.editor-page-intro')!
  expect(intro.querySelector('.editor-intro-lead')?.textContent).toBe(lead.join(' '))
  expect([...intro.querySelectorAll('ul > li')].map(item => item.textContent)).toEqual(bullets)
  const feedbackItem = intro.querySelector('ul > li:last-child')!
  const feedbackLinks = feedbackItem.querySelectorAll('a')
  expect(feedbackLinks).toHaveLength(1)
  expect(feedbackLinks[0].textContent).toBe(feedbackLinkText)
  expect(feedbackLinks[0].getAttribute('href')).toBe(feedbackUrl)
  expect(feedbackLinks[0].getAttribute('target')).toBe('_blank')
  expect(feedbackLinks[0].getAttribute('rel')).toBe('noopener noreferrer')
  const guideLink = intro.querySelector('ul > li:nth-last-child(2) a')!
  expect(guideLink.getAttribute('href')).toBe('/guide')
  expect(guideLink.getAttribute('target')).toBe('_blank')
  expect(page.querySelector('.document-menu-trigger')).not.toBeNull()
  expect(page.querySelector('.document-menu-panel')?.textContent).toContain(newLabel)
  expect(page.querySelector('.document-menu-panel')?.textContent).toContain(templateLabel)
})

describe('TOML handed over from the guide', () => {
  const toml = 'version = 1\n\n[[run]]\nstart = [0, 0]\nswitch_mount = "mx"\nkeys = ["Guide"]\n'
  beforeEach(() => { window.history.replaceState(null, '', tomlHandoffUrl('/', toml)) })
  afterEach(() => {
    window.sessionStorage.clear()
    window.history.replaceState(null, '', '/')
  })

  it('loads straight away when this tab has no work to lose', () => {
    const page = document.createElement('div')
    page.innerHTML = renderToStaticMarkup(<LayoutEditorPage />)
    expect(page.querySelector('.document-dialog')).toBeNull()
    expect(readEditorSessionRecovery()?.keys.map(key => key.legend.text.center)).toEqual(['Guide'])
  })

  it('announces a straight load with the same single switch_mount Warning as the Import dialog', () => {
    window.history.replaceState(null, '', tomlHandoffUrl('/', toml.replace('switch_mount = "mx"\n', '')
      .replace('keys = ["Guide"]', 'keys = ["Q", "W", "E", "R", "T"]')))
    const page = document.createElement('div')
    page.innerHTML = renderToStaticMarkup(<LayoutEditorPage />)
    expect(page.querySelector('.document-dialog')).toBeNull()
    expect(page.querySelector('.message-toast-message')?.textContent).toBe('Layout imported · 5 keys · 0 groups · 0 tags')
    expect([...page.querySelectorAll('.io-import-warnings li')].map(item => item.textContent))
      .toEqual(['Warning · 5 keys have no switch type (switch_mount): Q, W, E and 2 more'])
  })

  it('asks before replacing a layout this tab is working on', () => {
    const work = createInitialLayout()
    writeEditorSessionRecovery(work)
    const page = document.createElement('div')
    page.innerHTML = renderToStaticMarkup(<LayoutEditorPage />)
    expect(page.querySelector('dialog.document-dialog')).not.toBeNull()
    expect(page.querySelector('.io-confirm')?.textContent).toBe(wholeText(appI18n.t('document.dialog.replaceImport')))
    expect(readEditorSessionRecovery()).toEqual(work)
  })
})

describe('TOML handed over to a Playground tab that is already open', () => {
  const toml = 'version = 1\n\n[[run]]\nstart = [0, 0]\nswitch_mount = "mx"\nkeys = ["Guide"]\n'
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    Object.assign(HTMLDialogElement.prototype, { showModal: function(this: HTMLDialogElement) { this.open = true } })
    window.history.replaceState(null, '', '/')
  })
  afterEach(async () => {
    await act(async () => { root.unmount() })
    container.remove()
    window.sessionStorage.clear()
    window.history.replaceState(null, '', '/')
    vi.unstubAllGlobals()
  })
  async function mountAndNavigate() {
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    await act(async () => { root.render(<LayoutEditorPage />) })
    expect(container.querySelector('dialog.document-dialog')).toBeNull()
    await act(async () => {
      window.history.pushState(null, '', tomlHandoffUrl('/', toml))
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
  }

  it('loads straight away when the tab has no work to lose, as a fresh tab does', async () => {
    await mountAndNavigate()
    expect(window.location.hash).toBe('')
    expect(container.querySelector('dialog.document-dialog')).toBeNull()
    expect(readEditorSessionRecovery()?.keys.map(key => key.legend.text.center)).toEqual(['Guide'])
  })

  it('opens the Import dialog over the work in progress, as a fresh tab does', async () => {
    const work = createInitialLayout()
    writeEditorSessionRecovery(work)
    await mountAndNavigate()
    expect(window.location.hash).toBe('')
    expect(container.querySelector('dialog.document-dialog .io-confirm')?.textContent).toBe(wholeText(appI18n.t('document.dialog.replaceImport')))
    expect(readEditorSessionRecovery()).toEqual(work)
  })
})
