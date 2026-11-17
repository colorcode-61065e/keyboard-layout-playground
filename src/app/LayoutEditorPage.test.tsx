// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it } from 'vitest'
import { appI18n } from '../shared/i18n/i18n'
import { LayoutEditorPage } from './LayoutEditorPage'

afterEach(async () => { await appI18n.changeLanguage('en') })

it.each([
  ['ja', 'kiyuのXプロフィール',
    ['キーボードレイアウトを自由に試しながら、作成・編集できるページです。', 'PC・スマートフォンのどちらからでも操作できます。'],
    ['左上のメニューから、テンプレートを使って新しいレイアウトを作成できます。', 'キャンバス上のキーを直接選択して、位置の調整や回転ができます。さらに細かな編集は「詳細」から行えます。',
      '作成したレイアウトは、KLE JSONをはじめ、Sandbox独自TOML、PNG画像、SVG画像としてエクスポート（保存）できます。', '「詳細」の設定タブでは、グリッドサイズや印字フォントなど、編集環境の設定を変更できます。',
      'Keyboard Layout Sandboxへのご意見・ご要望がありましたら、フィードバックフォームからお知らせください。'],
    '新規作成', 'テンプレートから新規作成…', 'フィードバックフォーム',
    'https://docs.google.com/forms/d/e/1FAIpQLSeDshS5aq7DSN7V9MySteTbAzmjWxIZHg2tlpduuZX40bnycw/viewform'],
  ['en', 'kiyu on X',
    ['Experiment with, create, and edit keyboard layouts freely.', 'You can use this page on both desktop computers and smartphones.'],
    ['Open the menu at the top left to create a new layout from a template.', 'Select keys directly on the canvas to adjust their position or rotate them. Use Details for more precise editing.',
      'Export (save) your layout as KLE JSON, Sandbox TOML, a PNG image, or an SVG image.', 'In the Settings tab under Details, you can change the grid spacing, legend font, and other editing settings.',
      'Have feedback or suggestions for Keyboard Layout Sandbox? Let us know through the feedback form.'],
    'New', 'New from template…', 'feedback form',
    'https://docs.google.com/forms/d/e/1FAIpQLScp5xNXMTeG0vSNpdAsrkqkQ1cKYl6TA4pO7ylRjnG8G9jL5w/viewform'],
] as const)('shows the same two-line page heading, fixed Studio credit, and workflow intro in %s', async (locale, linkName, lead, bullets, newLabel, templateLabel, feedbackLinkText, feedbackUrl) => {
  await appI18n.changeLanguage(locale)
  const page = document.createElement('div')
  page.innerHTML = renderToStaticMarkup(<LayoutEditorPage />)
  const heading = page.querySelector<HTMLHeadingElement>('.editor-page-title')!
  expect(heading.tagName).toBe('H1')
  expect(heading.getAttribute('aria-label')).toBe('indiviJewel Studio by kiyu Keyboard Layout Sandbox')
  expect(heading.querySelector('.editor-page-brand')?.textContent).toBe('indiviJewel Studio')
  expect(heading.querySelector('.editor-page-credit')?.textContent).toBe('by kiyu')
  const creditLink = heading.querySelector('.editor-page-credit a')!
  expect(heading.querySelectorAll('a')).toHaveLength(1)
  expect(creditLink.textContent).toBe('kiyu')
  expect(creditLink.getAttribute('href')).toBe('https://x.com/CC_61065E')
  expect(creditLink.getAttribute('target')).toBe('_blank')
  expect(creditLink.getAttribute('rel')).toContain('noopener')
  expect(creditLink.getAttribute('rel')).toContain('noreferrer')
  expect(creditLink.getAttribute('aria-label')).toBe(linkName)
  expect(heading.querySelector('.editor-page-name')?.textContent).toBe('Keyboard Layout Sandbox')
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
  expect(page.querySelector('.document-menu-trigger')).not.toBeNull()
  expect(page.querySelector('.document-menu-panel')?.textContent).toContain(newLabel)
  expect(page.querySelector('.document-menu-panel')?.textContent).toContain(templateLabel)
})
