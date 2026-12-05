// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appI18n } from '../../shared/i18n/i18n'
import { readTomlHandoff } from '../../shared/tomlHandoff'
import { TomlGuidePage } from './TomlGuidePage'
import { TOML_GUIDE_EXAMPLES, TOML_GUIDE_FRAGMENTS } from './tomlGuideExamples'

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
  expect(anchors).toHaveLength(14)
  expect([...page.querySelectorAll('nav ol ol a')].map(link => link.getAttribute('href'))).toEqual(['#rotation-offset', '#rotation-origin'])
  expect(page.querySelector('#rotation-offset')?.closest('.toml-guide-section')?.id).toBe('offset')
  expect(page.querySelector('#rotation-origin')?.closest('.toml-guide-section')?.id).toBe('rotation')
  expect(page.querySelector('#toml a[target="_blank"]')?.getAttribute('href'))
    .toBe(locale === 'ja' ? 'https://toml.io/ja/v1.0.0' : 'https://toml.io/en/v1.0.0')
  for (const anchor of anchors) {
    const section = page.querySelector(anchor!)
    expect(section?.tagName).toBe('SECTION')
    expect(section?.querySelector('h2, h3')?.textContent).toBe(page.querySelector(`nav a[href="${anchor}"]`)?.textContent)
  }
  expect(page.querySelector('.toml-guide-footer a[target="_blank"]')?.getAttribute('href')).toBe(feedbackUrl)
  expect([...page.querySelectorAll('.toml-guide-sandbox-link')].map(link => link.getAttribute('href')))
    .toEqual(['/layout-sandbox', '/layout-sandbox'])
})

const PAGE_ORDER = ['split', 'minimal', 'units', 'rows', 'columns', 'offset', 'rotationOffset',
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
    expect(page.querySelectorAll('#rotation-offset rect.toml-guide-unrotated')).toHaveLength(1)
    expect(page.querySelectorAll('#rotation-origin rect.toml-guide-unrotated')).toHaveLength(6)
  }
})

it.each([['en', 'Purpose'], ['ja', '目的']] as const)('opens the %s guide with its purpose, then an example unlike the column section', async (locale, heading) => {
  await appI18n.changeLanguage(locale)
  const page = render()
  const purpose = page.querySelector('#purpose')!
  expect(page.querySelector('.toml-guide-section')).toBe(purpose)
  expect(purpose.querySelector('h2')?.textContent).toBe(heading)
  expect([...purpose.children].map(child => child.tagName + (child.className ? '.' + child.className : ''))).toEqual(
    ['H2', 'P', 'P', 'P', 'DIV.toml-guide-example', 'UL.toml-guide-features', 'P'])
  expect(purpose.children[1].textContent).toBe(appI18n.t('tomlGuide.purpose.p1'))
  expect([...purpose.querySelectorAll('li')].map(item => item.textContent)).toEqual(
    ['scope', 'adjust', 'formats'].map(key => appI18n.t(`tomlGuide.purpose.${key}`)))
  expect(TOML_GUIDE_EXAMPLES.split.toml).not.toBe(TOML_GUIDE_EXAMPLES.columns.toml)
})

it.each(['en', 'ja'] as const)('teaches the %s column rules with short pieces before the complete example', async locale => {
  await appI18n.changeLanguage(locale)
  const columns = render().querySelector('#columns')!
  const fragments = [...columns.querySelectorAll('[data-format="Sandbox TOML fragment"]')]
  expect(fragments.map(fragment => fragment.getAttribute('data-fragment'))).toEqual(Object.keys(TOML_GUIDE_FRAGMENTS))
  for (const fragment of fragments) {
    const id = fragment.getAttribute('data-fragment') as keyof typeof TOML_GUIDE_FRAGMENTS
    const text = fragment.textContent!
    expect(text.endsWith(TOML_GUIDE_FRAGMENTS[id].toml)).toBe(true)
    expect(text.startsWith('# ' + appI18n.t('tomlGuide.errorComment', { message: '' }))).toBe('error' in TOML_GUIDE_FRAGMENTS[id])
    expect(fragment.querySelector('button, a')).toBeNull()
  }
  // Only the complete example at the end can be copied or opened in the Sandbox.
  expect(columns.querySelectorAll('.toml-guide-snippet-actions')).toHaveLength(1)
  expect(columns.lastElementChild?.classList.contains('toml-guide-example')).toBe(true)
  expect(columns.querySelector('.toml-guide-example .toml-guide-definitions')).toBeNull()
})

it('shows every definition list the same way, with each term as highlighted code', () => {
  const page = render()
  const lists = [...page.querySelectorAll('dl')]
  expect(lists.length).toBeGreaterThan(5)
  for (const list of lists) {
    expect(list.classList.contains('toml-guide-definitions')).toBe(true)
    for (const term of list.querySelectorAll('dt')) expect(term.firstElementChild?.tagName).toBe('CODE')
  }
  expect(page.querySelector('#columns dt code .toml-guide-token-string')?.textContent).toBe('"row"')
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
