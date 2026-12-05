// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appI18n } from '../../shared/i18n/i18n'
import { readTomlHandoff } from '../../shared/tomlHandoff'
import { TomlGuidePage } from './TomlGuidePage'
import { TOML_GUIDE_EXAMPLES } from './tomlGuideExamples'

afterEach(async () => { await appI18n.changeLanguage('en') })

function render() {
  const page = document.createElement('div')
  page.innerHTML = renderToStaticMarkup(<TomlGuidePage />)
  return page
}

it.each([
  ['en', 'Sandbox TOML Guide', 'Contents', 'https://docs.google.com/forms/d/e/1FAIpQLScp5xNXMTeG0vSNpdAsrkqkQ1cKYl6TA4pO7ylRjnG8G9jL5w/viewform'],
  ['ja', 'Sandbox TOML ガイド', '目次', 'https://docs.google.com/forms/d/e/1FAIpQLSeDshS5aq7DSN7V9MySteTbAzmjWxIZHg2tlpduuZX40bnycw/viewform'],
] as const)('renders the %s guide with a working table of contents', async (locale, title, contents, feedbackUrl) => {
  await appI18n.changeLanguage(locale)
  const page = render()
  expect(page.querySelector('h1')?.textContent).toBe(title)
  expect(page.querySelector('nav')?.getAttribute('aria-label')).toBe(contents)
  const anchors = [...page.querySelectorAll('nav a')].map(link => link.getAttribute('href'))
  expect(anchors).toHaveLength(12)
  expect(page.querySelector('#toml a[target="_blank"]')?.getAttribute('href'))
    .toBe(locale === 'ja' ? 'https://toml.io/ja/v1.0.0' : 'https://toml.io/en/v1.0.0')
  for (const anchor of anchors) {
    const section = page.querySelector(anchor!)
    expect(section?.tagName).toBe('SECTION')
    expect(section?.querySelector('h2')?.textContent).toBe(page.querySelector(`nav a[href="${anchor}"]`)?.textContent)
  }
  expect(page.querySelector('.toml-guide-footer a[target="_blank"]')?.getAttribute('href')).toBe(feedbackUrl)
  expect([...page.querySelectorAll('.toml-guide-sandbox-link')].map(link => link.getAttribute('href')))
    .toEqual(['/layout-sandbox', '/layout-sandbox'])
})

// The column stagger opens the guide, then every example appears once in its own section.
const PAGE_ORDER = ['columns', 'minimal', 'units', 'rows', 'columns', 'offset', 'rotationOffset',
  'rotation', 'rotationOrigin', 'legend', 'defaults'] as const

it('shows every example verbatim in both languages, each with a rendered preview', async () => {
  expect(new Set(PAGE_ORDER)).toEqual(new Set(Object.keys(TOML_GUIDE_EXAMPLES)))
  for (const locale of ['en', 'ja'] as const) {
    await appI18n.changeLanguage(locale)
    const page = render()
    const code = (format: string) => [...page.querySelectorAll(`[data-format="${format}"] pre code`)]
      .map(block => block.textContent)
    expect(code('Sandbox TOML')).toEqual(PAGE_ORDER.map(id => TOML_GUIDE_EXAMPLES[id].toml))
    expect(code('KLE JSON')).toEqual(PAGE_ORDER.map(id => TOML_GUIDE_EXAMPLES[id].kle))
    const previews = [...page.querySelectorAll('svg.toml-guide-preview')]
    expect(previews).toHaveLength(PAGE_ORDER.length)
    for (const preview of previews) expect(preview.querySelector('[data-key-id]')).not.toBeNull()
    expect(page.querySelectorAll('svg.toml-guide-preview circle.toml-guide-pivot')).toHaveLength(3)
    expect(page.querySelector('#about .toml-guide-example')?.nextElementSibling?.tagName).toBe('P')
    expect(page.querySelector('#about')?.children[1].textContent).toBe(appI18n.t('tomlGuide.about.example'))
  }
})

it('puts the preview first and colours code without changing its text', () => {
  const page = render()
  for (const example of page.querySelectorAll('.toml-guide-example')) {
    expect(example.firstElementChild?.classList.contains('toml-guide-preview-figure')).toBe(true)
  }
  const toml = page.querySelector('#minimal [data-format="Sandbox TOML"] code')!
  expect(toml.querySelector('.toml-guide-token-table')?.textContent).toBe('[[run]]')
  expect(toml.querySelector('.toml-guide-token-key')?.textContent).toBe('version')
  expect(page.querySelector('#minimal [data-format="KLE JSON"] .toml-guide-token-key')?.textContent).toBe('"a"')
})

it.each(['en', 'ja'] as const)('lets readers copy each %s TOML example or open it in the Sandbox', async locale => {
  await appI18n.changeLanguage(locale)
  const page = render()
  const snippets = [...page.querySelectorAll('[data-format="Sandbox TOML"]')]
  expect(snippets).toHaveLength(PAGE_ORDER.length)
  snippets.forEach((snippet, index) => {
    expect(snippet.querySelector('button')?.textContent).toBe(appI18n.t('tomlGuide.copy'))
    const open = snippet.querySelector('a')!
    expect(open.textContent).toBe(appI18n.t('tomlGuide.openInSandbox'))
    expect(open.getAttribute('target')).toBe('_blank')
    const url = new URL(open.getAttribute('href')!, 'https://studio.example')
    expect(url.pathname).toBe('/layout-sandbox')
    expect(readTomlHandoff(url.hash)).toBe(TOML_GUIDE_EXAMPLES[PAGE_ORDER[index]].toml)
  })
})

it('lets readers skip the TOML basics', () => {
  const page = render()
  const skip = page.querySelector('#toml .toml-guide-skip a')!
  expect(skip.getAttribute('href')).toBe('#minimal')
  expect(skip.textContent).toBe(appI18n.t('tomlGuide.minimal.title'))
  expect(page.querySelector('#toml details')?.hasAttribute('open')).toBe(true)
})

describe('KLE JSON comparison', () => {
  afterEach(() => { window.localStorage.clear() })

  it('is shown by default, with the note inside each collapsible block', () => {
    const page = render()
    const blocks = [...page.querySelectorAll('details[data-format="KLE JSON"]')]
    expect(blocks).toHaveLength(PAGE_ORDER.length)
    expect(blocks.every(block => block.hasAttribute('open'))).toBe(true)
    expect(page.querySelector<HTMLInputElement>('.toml-guide-kle-switch input')?.checked).toBe(true)
    expect(page.querySelector('#minimal details[data-format="KLE JSON"] .toml-guide-kle-note')?.textContent)
      .toBe(appI18n.t('tomlGuide.minimal.kle'))
  })

  it('starts hidden everywhere when the reader turned it off before', () => {
    window.localStorage.setItem('indivijewel-studio:toml-guide-show-kle', 'false')
    const page = render()
    expect([...page.querySelectorAll('details[data-format="KLE JSON"]')].some(block => block.hasAttribute('open'))).toBe(false)
    expect(page.querySelector<HTMLInputElement>('.toml-guide-kle-switch input')?.checked).toBe(false)
  })

  it('toggles every example at once and remembers the choice', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    await act(async () => { root.render(<TomlGuidePage />) })
    const toggle = container.querySelector<HTMLInputElement>('.toml-guide-kle-switch input')!
    await act(async () => { toggle.click() })
    expect([...container.querySelectorAll('details[data-format="KLE JSON"]')].some(block => block.hasAttribute('open'))).toBe(false)
    expect(window.localStorage.getItem('indivijewel-studio:toml-guide-show-kle')).toBe('false')
    await act(async () => { toggle.click() })
    expect([...container.querySelectorAll('details[data-format="KLE JSON"]')].every(block => block.hasAttribute('open'))).toBe(true)
    await act(async () => { root.unmount() })
    container.remove()
    vi.unstubAllGlobals()
  })
})
