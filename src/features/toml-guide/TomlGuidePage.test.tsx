// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appI18n } from '../../shared/i18n/i18n'
import { readTomlHandoff } from '../../shared/tomlHandoff'
import { importToml } from '../../core/io/toml/import'
import { plainText } from './richTextMarks'
import { TomlGuidePage } from './TomlGuidePage'
import { TOML_GUIDE_EXAMPLES, TOML_GUIDE_FRAGMENTS, type TomlGuideFragment } from './tomlGuideExamples'

afterEach(async () => { await appI18n.changeLanguage('en') })

function render() {
  const page = document.createElement('div')
  page.innerHTML = renderToStaticMarkup(<TomlGuidePage />)
  return page
}

it.each([
  ['en', 'KLP TOML Guide', 'Contents', 'https://docs.google.com/forms/d/e/1FAIpQLScp5xNXMTeG0vSNpdAsrkqkQ1cKYl6TA4pO7ylRjnG8G9jL5w/viewform'],
  ['ja', 'KLP TOML ガイド', '目次', 'https://docs.google.com/forms/d/e/1FAIpQLSeDshS5aq7DSN7V9MySteTbAzmjWxIZHg2tlpduuZX40bnycw/viewform'],
] as const)('renders the %s guide with a working table of contents', async (locale, title, contents, feedbackUrl) => {
  await appI18n.changeLanguage(locale)
  const page = render()
  expect(page.querySelector('h1')?.textContent).toBe(title)
  expect(page.querySelector('nav')?.getAttribute('aria-label')).toBe(contents)
  const anchors = [...page.querySelectorAll('nav a')].map(link => link.getAttribute('href'))
  // The fifteen sections, numbered; subsections are read within them, not listed.
  expect(anchors).toHaveLength(15)
  expect(page.querySelectorAll('nav ol ol')).toHaveLength(0)
  expect([...page.querySelectorAll('nav .toml-guide-contents-number')].map(number => number.textContent)).toEqual(
    Array.from({ length: 15 }, (_, index) => String(index + 1)))
  expect(page.querySelector('#rotation-offset')?.closest('.toml-guide-section')?.id).toBe('offset')
  expect(page.querySelector('#rotation-origin')?.closest('.toml-guide-section')?.id).toBe('rotation')
  expect(page.querySelector('#toml a[target="_blank"]')?.getAttribute('href'))
    .toBe(locale === 'ja' ? 'https://toml.io/ja/v1.0.0' : 'https://toml.io/en/v1.0.0')
  for (const anchor of anchors) {
    const section = page.querySelector(anchor!)
    expect(section?.tagName).toBe('SECTION')
    // Each entry names its section's heading, after its number.
    const heading = section?.querySelector('h2')
    const entry = page.querySelector(`nav a[href="${anchor}"]`)!
    expect(heading?.textContent).toBe(entry.lastElementChild?.textContent)
  }
  expect(page.querySelector('.toml-guide-footer a[target="_blank"]')?.getAttribute('href')).toBe(feedbackUrl)
  // One main button at the top; the same link at the end is secondary.
  expect([...page.querySelectorAll('.toml-guide-header .toml-guide-sandbox-link')].map(link => link.getAttribute('href'))).toEqual(['/'])
  expect(page.querySelectorAll('.toml-guide-sandbox-link')).toHaveLength(1)
  expect(page.querySelector('.toml-guide-footer .toml-guide-secondary-link')?.getAttribute('href')).toBe('/')
})

const PAGE_ORDER = ['split', 'minimal', 'units', 'rows', 'columns', 'offset', 'rotationOffset',
  'rotation', 'rotationOrigin', 'legend', 'defaults', 'encoder', 'trackball', 'board'] as const

it('shows every example verbatim in both languages, each with a rendered preview', async () => {
  expect(new Set(PAGE_ORDER)).toEqual(new Set(Object.keys(TOML_GUIDE_EXAMPLES)))
  for (const locale of ['en', 'ja'] as const) {
    await appI18n.changeLanguage(locale)
    const page = render()
    const code = (format: string) => [...page.querySelectorAll(`[data-format="${format}"] pre code`)]
      .map(block => block.textContent)
    expect(code('KLP TOML')).toEqual(PAGE_ORDER.map(id => TOML_GUIDE_EXAMPLES[id].toml))
    expect(code('KLE JSON')).toEqual(PAGE_ORDER.map(id => TOML_GUIDE_EXAMPLES[id].kle))
    const previews = [...page.querySelectorAll('.toml-guide-example svg.toml-guide-preview')]
    expect(previews).toHaveLength(PAGE_ORDER.length)
    for (const preview of previews) expect(preview.querySelector('[data-key-id]')).not.toBeNull()
    expect(page.querySelectorAll('.toml-guide-example circle.toml-guide-pivot')).toHaveLength(3)
    expect(page.querySelectorAll('#rotation-offset .toml-guide-example rect.toml-guide-unrotated')).toHaveLength(1)
    expect(page.querySelectorAll('#rotation-origin rect.toml-guide-unrotated')).toHaveLength(6)
  }
})

it.each([['en', 'Purpose'], ['ja', '目的']] as const)('opens the %s guide with its purpose, then an example unlike the column section', async (locale, heading) => {
  await appI18n.changeLanguage(locale)
  const page = render()
  const purpose = page.querySelector('#purpose')!
  expect(page.querySelector('.toml-guide-section')).toBe(purpose)
  expect(purpose.querySelector('h2')?.textContent).toBe(heading)
  expect([...purpose.children].map(child => child.tagName)).toEqual(['H2', 'P', 'UL', 'P', 'UL', 'P', 'P', 'DIV', 'P'])
  expect(purpose.children[1].textContent).toBe(appI18n.t('tomlGuide.purpose.p1'))
  expect([...purpose.querySelectorAll('li strong')].map(item => item.textContent)).toEqual(
    ['goal1', 'goal2'].map(key => plainText(appI18n.t(`tomlGuide.purpose.${key}`))))
  expect(purpose.children[3].querySelector('strong')).not.toBeNull()
  expect(purpose.children[7].className).toBe('toml-guide-example')
  expect(purpose.lastElementChild?.textContent).toBe(plainText(appI18n.t('tomlGuide.purpose.switchMount')))
  // The other points moved: scope to the lead, the format choice to the Playground section.
  expect(page.querySelector('.toml-guide-lead')?.textContent).toContain(locale === 'ja' ? 'キーコード、レイヤー、マクロは含みません' : 'keycodes, layers and macros are not part of it')
  expect(page.querySelector('#playground')?.textContent).toContain(plainText(appI18n.t('tomlGuide.sandbox.formats')))
  expect(TOML_GUIDE_EXAMPLES.split.toml).not.toBe(TOML_GUIDE_EXAMPLES.columns.toml)
})

// Which section teaches each rule with a short piece, in page order.
const FRAGMENT_SECTIONS = {
  minimal: ['minimalRun', 'minimalSwitchMount', 'runWithoutStart'],
  units: ['unitsPitch', 'unitsSizeInMillimetres'],
  rows: ['rowsTwoRuns', 'rowsWideKey'],
  columns: ['columnDirection', 'columnStagger', 'columnUpwards', 'columnUnknownDirection'],
  offset: ['offsetOneKey'],
  rotation: ['rotationRun', 'rotationKey', 'keyWithoutPosition'],
  legend: ['legendPositions', 'legendStyle', 'legendUnknownPosition'],
  defaults: ['defaultsOverride', 'defaultsReplace', 'groupsAndTags'],
  encoder: ['encoderOne', 'encoderLegend'],
  trackball: ['trackballCentred', 'trackballOffset', 'trackballPush'],
  board: ['boardOne', 'boardColor'],
} as const

it.each(['en', 'ja'] as const)('teaches the %s rules with short pieces before each complete example', async locale => {
  await appI18n.changeLanguage(locale)
  const page = render()
  expect(Object.values(FRAGMENT_SECTIONS).flat()).toEqual(Object.keys(TOML_GUIDE_FRAGMENTS))
  for (const [section, ids] of Object.entries(FRAGMENT_SECTIONS)) {
    const element = page.querySelector('#' + section)!
    const fragments = [...element.querySelectorAll('[data-format="KLP TOML fragment"]')]
    expect(fragments.map(fragment => fragment.getAttribute('data-fragment'))).toEqual(ids)
    for (const fragment of fragments) {
      const id = fragment.getAttribute('data-fragment') as keyof typeof TOML_GUIDE_FRAGMENTS
      const piece: TomlGuideFragment = TOML_GUIDE_FRAGMENTS[id]
      const text = fragment.textContent!
      expect(text.endsWith(piece.toml)).toBe(true)
      expect(text.startsWith('# ' + appI18n.t('tomlGuide.errorComment', { message: '' }))).toBe(piece.error !== undefined)
      expect(fragment.querySelector('button, a')).toBeNull()
      // Only pieces about where keys end up get a preview, right below them.
      const preview = fragment.nextElementSibling?.querySelector('svg.toml-guide-fragment-preview')
      expect(preview != null).toBe(piece.preview === true)
      // The piece and its preview share one bordered block.
      expect(fragment.parentElement?.classList.contains('toml-guide-fragment-with-preview')).toBe(piece.preview === true)
      if (piece.preview) expect(preview!.querySelector('[data-key-id], [data-part-id]')).not.toBeNull()
      // An Error piece is marked on the dark block and labelled above it.
      expect(fragment.classList.contains('toml-guide-fragment-error')).toBe(piece.error !== undefined)
      expect(fragment.previousElementSibling?.textContent === appI18n.t('tomlGuide.errorLabel')).toBe(piece.error !== undefined)
    }
    // Only the complete examples can be copied or opened in the Playground.
    expect(element.querySelectorAll('.toml-guide-fragment .toml-guide-snippet-actions')).toHaveLength(0)
    const firstExample = element.querySelector('.toml-guide-example')!
    expect(fragments.every(fragment => fragment.compareDocumentPosition(firstExample) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
  }
  expect(page.querySelectorAll('svg.toml-guide-fragment-preview circle.toml-guide-pivot')).toHaveLength(2)
  expect(page.querySelectorAll('#rotation svg.toml-guide-fragment-preview rect.toml-guide-unrotated')).toHaveLength(3)
})

it.each(['en', 'ja'] as const)('says once, at the end of the %s TOML basics, that short pieces leave out version = 1', async locale => {
  await appI18n.changeLanguage(locale)
  const page = render()
  const note = plainText(appI18n.t('tomlGuide.toml.fragments'))
  expect(page.querySelector('#toml')?.lastElementChild?.textContent).toBe(note)
  expect(page.querySelector('main')!.textContent!.split(note)).toHaveLength(2)
  expect(page.querySelector('main')!.textContent).not.toContain(locale === 'ja' ? 'この節の短い例' : 'in this section leave out')
})

it.each(['en', 'ja'] as const)('lists the %s direction aliases as the importer reads them', async locale => {
  await appI18n.changeLanguage(locale)
  const values = render().querySelector('#columns dl')!.nextElementSibling!
  expect([...values.querySelectorAll('code')].map(code => code.textContent))
    .toEqual(expect.arrayContaining(['x', 'row', '-x', '-row', 'y', 'column', '-y', '-column']))
  for (const [alias, direction] of [['x', 'row'], ['-x', '-row'], ['y', 'column'], ['-y', '-column']]) {
    const keys = (value: string) => {
      const result = importToml(`version = 1\n\n[[run]]\nstart = [0, 0]\ndirection = "${value}"\nkeys = ["A", "B"]\n`)
      if (!result.ok) throw new Error(value)
      return result.layout.keys.map(key => key.position)
    }
    expect(keys(alias)).toEqual(keys(direction))
  }
})

it('shows every definition list the same way, with each term as highlighted code', () => {
  const page = render()
  const lists = [...page.querySelectorAll('dl')]
  // Lists stay only where they are a reference to look values up in; rules are taught by pieces.
  expect(lists.map(list => list.closest('.toml-guide-subsection, .toml-guide-section')?.id)).toEqual(['toml', 'columns', 'rotation-origin', 'defaults', 'encoder', 'trackball', 'board', 'playground'])
  for (const list of lists) {
    expect(list.classList.contains('toml-guide-definitions')).toBe(true)
    for (const term of list.querySelectorAll('dt')) expect(term.firstElementChild?.tagName).toBe('CODE')
  }
  expect(page.querySelector('#columns dt code .toml-guide-token-string')?.textContent).toBe('"row"')
})

it('stacks every example as preview, TOML, KLE JSON and colours code without changing its text', () => {
  const page = render()
  for (const example of page.querySelectorAll('.toml-guide-example')) {
    expect([...example.children].slice(0, 3).map(child => child.className.split(' ')[0]))
      .toEqual(['toml-guide-preview-figure', 'toml-guide-snippet', 'toml-guide-kle'])
    expect([...example.children].slice(1, 3).map(child => child.getAttribute('data-format'))).toEqual(['KLP TOML', 'KLE JSON'])
    // The preview keeps its own size and only shrinks, so a small layout gets a small frame.
    const preview = example.querySelector('svg.toml-guide-preview')!
    const [, , width, height] = preview.getAttribute('viewBox')!.split(' ').map(Number)
    expect(Number(preview.getAttribute('width')) / width).toBeCloseTo(Number(preview.getAttribute('height')) / height, 9)
  }
  // Every code block is dark; inline code is not.
  for (const block of page.querySelectorAll('[data-format] pre')) expect(block.closest('.toml-guide-dark')).not.toBeNull()
  expect(page.querySelector('p .toml-guide-inline-code')?.closest('.toml-guide-dark')).toBeNull()
  const toml = page.querySelector('#minimal [data-format="KLP TOML"] code')!
  expect(toml.querySelector('.toml-guide-token-table')?.textContent).toBe('[[run]]')
  expect(toml.querySelector('.toml-guide-token-key')?.textContent).toBe('version')
  expect(page.querySelector('#minimal [data-format="KLE JSON"] .toml-guide-token-key')?.textContent).toBe('"a"')
})

it.each(['en', 'ja'] as const)('lets readers copy each %s TOML example or open it in the TOML editor or the Playground', async locale => {
  await appI18n.changeLanguage(locale)
  const page = render()
  const snippets = [...page.querySelectorAll('[data-format="KLP TOML"]')]
  expect(snippets).toHaveLength(PAGE_ORDER.length)
  snippets.forEach((snippet, index) => {
    expect(snippet.querySelector('button')?.textContent).toBe(appI18n.t('tomlGuide.copy'))
    const links = [...snippet.querySelectorAll('a')]
    expect(links.map(link => link.textContent)).toEqual([appI18n.t('tomlGuide.openInEditor'), appI18n.t('tomlGuide.openInSandbox')])
    links.forEach((link, linkIndex) => {
      expect(link.getAttribute('target')).toBe('_blank')
      const url = new URL(link.getAttribute('href')!, 'https://studio.example')
      expect(url.pathname).toBe(['/toml-editor', '/'][linkIndex])
      expect(readTomlHandoff(url.hash)).toBe(TOML_GUIDE_EXAMPLES[PAGE_ORDER[index]].toml)
    })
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
      .toBe(plainText(appI18n.t('tomlGuide.minimal.kle')))
  })

  it('starts hidden everywhere when the reader turned it off before', () => {
    window.localStorage.setItem('indivijewel-box:toml-guide-show-kle', 'false')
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
    expect(window.localStorage.getItem('indivijewel-box:toml-guide-show-kle')).toBe('false')
    await act(async () => { toggle.click() })
    expect([...container.querySelectorAll('details[data-format="KLE JSON"]')].every(block => block.hasAttribute('open'))).toBe(true)
    await act(async () => { root.unmount() })
    container.remove()
    vi.unstubAllGlobals()
  })
})

it.each(['en', 'ja'] as const)('shows code in %s prose and headings as the same inline code as definition terms', async locale => {
  await appI18n.changeLanguage(locale)
  const page = render()
  const code = (selector: string) => [...page.querySelectorAll(`${selector} code.toml-guide-inline-code`)].map(item => item.textContent)
  expect(code('#columns > p')).toEqual(expect.arrayContaining(['direction = "column"', 'start', '-column']))
  expect(code('#units > p')).toEqual(expect.arrayContaining(['"18mm"', 'pitch']))
  expect(code('#toml > p')).toEqual(['version = 1'])
  expect(code('#rotation-origin h3')).toEqual(['rotation_origin'])
  expect(code('#minimal > p')).toContain('version = 1')
  expect(code('#defaults dt')).toContain('[metadata]')
  // No mark is left over as visible text.
  expect(page.querySelector('main')?.textContent).not.toMatch(/`|\*\*/)
})

it.each(['en', 'ja'] as const)('draws the %s coordinate diagram at the top of the coordinates section', async locale => {
  await appI18n.changeLanguage(locale)
  const units = render().querySelector('#units')!
  expect(units.children[1].className).toBe('toml-guide-coordinates')
  expect([...units.querySelectorAll('.toml-guide-coordinate-rules > li')].map(item => item.textContent))
    .toEqual(['axes', 'position', 'rotation', 'kleDirection', 'negative'].map(key => plainText(appI18n.t(`tomlGuide.units.${key}`))))
  expect(units.children[2].className).toContain('toml-guide-coordinate-rules')
  const figure = units.querySelector('svg')!
  // The turned key pivots on the same corner the start label marks.
  expect(figure.querySelector('.toml-guide-figure-turned')?.getAttribute('transform')).toBe('rotate(20 120 60)')
  expect([figure.querySelector('.toml-guide-figure-corner')?.getAttribute('cx'), figure.querySelector('.toml-guide-figure-corner')?.getAttribute('cy')]).toEqual(['120', '60'])
  expect(figure.getAttribute('aria-label')).toBe(appI18n.t('tomlGuide.units.figure.label'))
  expect(units.querySelector('.toml-guide-figure-legend')?.textContent).toBe(appI18n.t('tomlGuide.units.figure.legend'))
  const labels = [...figure.querySelectorAll('text')].map(text => text.textContent)
  expect(labels).toEqual(expect.arrayContaining(['[0, 0]', 'start = [2, 1]', '1u = 19.05mm',
    appI18n.t('tomlGuide.units.figure.x'), appI18n.t('tomlGuide.units.figure.y'),
    (appI18n.t('tomlGuide.units.figure.rotation') as string).replace('\n', '')]))
  expect(units.querySelector('h2')?.textContent).toBe(locale === 'ja' ? '座標と単位' : 'Coordinates and units')
  expect(render().querySelector('#rotation a[href="#units"]')?.textContent).toBe(units.querySelector('h2')?.textContent)
})
