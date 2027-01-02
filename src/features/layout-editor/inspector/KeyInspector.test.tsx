import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { I18nextProvider } from 'react-i18next'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { KeyInspector, SelectionInspectorContent } from './KeyInspector'
import type { SelectionInspectorView } from './inspectorNavigation'
import { createAppI18n } from '../../../shared/i18n/i18n'

const entityProps = { commitDocument: () => 'noop' as const, setSelection: () => undefined }

function layout() {
  const value = createDefaultLayout({ name: 'Inspector' })
  value.keys = [createDefaultKey({ id: 'key-17', position: { x: 0, y: 0 }, primary: { width: .89, height: 1 } }),
    createDefaultKey({ id: 'key-18', position: { x: 1, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'key-19', position: { x: 2, y: 0 }, primary: { width: 1, height: 1 } })]
  return value
}
const render = (selectedKeyIds: string[], view: SelectionInspectorView = 'overview', locale: 'en' | 'ja' = 'en') => {
  const value = layout()
  return renderToStaticMarkup(<I18nextProvider i18n={createAppI18n(locale)}><SelectionInspectorContent layout={value}
    open={view === 'overview' ? undefined : view} onOpenChange={() => undefined} selection={{ selectedKeyIds, activeKeyId: selectedKeyIds.at(-1) }}
    issues={validateKeyboardLayout(value)} interactionActive={false} commit={() => 'noop'} {...entityProps} />
  </I18nextProvider>)
}

describe('Key Inspector selection contract', () => {
  it('shows the concise English guidance for Selection 0', () => {
    const html = render([])
    expect(html).toContain('Select keys or parts to edit their settings here.')
    expect(html).not.toContain('Rotation (absolute)')
  })

  it('shows the closed section headings and the Key summary for Selection 1', () => {
    const html = render(['key-17'])
    expect(html).not.toContain('Rotation (absolute)')
    expect(html).toContain('key-17')
    expect(html).toMatch(/<button type="button" id="[^"]+" aria-expanded="false" aria-controls="[^"]+"><strong>Geometry<\/strong>/)
    expect(html).toContain('Legend')
    expect(html).toContain('Membership')
    expect(html).not.toContain('New Group')
  })

  it('renders the fixed Top 9 + Front 3 picker with Center selected by default', () => {
    const html = render(['key-17'], 'legend')
    expect((html.match(/aria-label="Legend position /g) ?? [])).toHaveLength(12)
    expect(html).toContain('aria-label="Legend position Center" aria-pressed="true"')
    expect(html).toContain('aria-label="Top legend positions"')
    expect(html).toContain('aria-label="Front legend positions"')
    expect(html).toContain('Selected: Center')
  })

  it('shows indicators/effective values/custom sizes and keeps kleHtml inert', () => {
    const value = layout()
    value.keys[0].legend = { text: { center: '<b>Esc</b>', 'top-left': 'Caps\nLock' },
      defaultColor: 'invalid\ncolor', defaultSize: 0, colors: { center: '#222222' }, sizes: { center: 2.5 },
      kleHtml: { center: '<script>window.evil=1</script>', 'front-right': '<i>FR</i>' } }
    const html = renderToStaticMarkup(<SelectionInspectorContent layout={value} open="legend" onOpenChange={() => undefined}
      selection={{ selectedKeyIds: ['key-17'], activeKeyId: 'key-17' }} issues={validateKeyboardLayout(value)}
      interactionActive={false} commit={() => 'noop'} {...entityProps} />)
    expect(html).toContain('&lt;b&gt;Esc&lt;/b&gt;')
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('window.evil')
    expect(html).toContain('KLE HTML preserved')
    expect(html).toContain('Effective color')
    expect(html).toContain('Effective size')
    // Sizes off the 1–9 steps are shown as they are, in the value and on the slider, and kept until moved.
    expect(html).toContain('<output class="inspector-slider-value" aria-hidden="true">0</output>')
    expect(html).toContain('<output class="inspector-slider-value" aria-hidden="true">2.5</output>')
    expect(html).toMatch(/aria-label="Default legend size"[^>]*aria-valuetext="0"/)
    expect(html).toMatch(/aria-label="Position legend size"[^>]*aria-valuetext="2.5"/)
    expect(html).toContain('Expected canonical #RRGGBB color')
    expect((html.match(/data-has-data="true"/g) ?? []).length).toBeGreaterThanOrEqual(3)
  })

  it('shows only count summary for multi-selection, never Active Key properties', () => {
    const html = render(['key-17', 'key-18', 'key-19'])
    expect(html).toContain('3 keys selected')
    expect(html).not.toContain('key-19')
    expect(html).not.toContain('Rotation (absolute)')
  })

  it('disables property controls while a gesture is active', () => {
    const value = layout()
    const html = renderToStaticMarkup(<KeyInspector layout={value}
      selection={{ selectedKeyIds: ['key-17'], activeKeyId: 'key-17' }} issues={validateKeyboardLayout(value)}
      interactionActive commit={() => 'noop'} {...entityProps} />)
    expect(html).toContain('Gesture active')
    expect(html).toContain('aria-selected="true"')
    const detail = renderToStaticMarkup(<SelectionInspectorContent layout={value} open="geometry" onOpenChange={() => undefined}
      selection={{ selectedKeyIds: ['key-17'], activeKeyId: 'key-17' }} issues={validateKeyboardLayout(value)}
      interactionActive commit={() => 'noop'} {...entityProps} />)
    expect((detail.match(/disabled=""/g) ?? []).length).toBeGreaterThan(4)
  })

  it('renders raw invalid color and warnings without a picker fallback', () => {
    const value = layout()
    value.keys[0].keycapStyle = { profile: 'DSA', profileRow: 4, color: 'red' }
    value.keys[0].switchMount = 'mx'
    const html = renderToStaticMarkup(<SelectionInspectorContent layout={value} open="style" onOpenChange={() => undefined}
      selection={{ selectedKeyIds: ['key-17'], activeKeyId: 'key-17' }} issues={validateKeyboardLayout(value)}
      interactionActive={false} commit={() => 'noop'} {...entityProps} />)
    expect(html).toContain('value="red"')
    expect(html).not.toContain('aria-label="Color picker"')
    expect(html).toContain('Expected canonical #RRGGBB color')
    expect(html).toContain('This profile row is ignored by the current profile.')
    const overview = renderToStaticMarkup(<SelectionInspectorContent layout={value} open={undefined} onOpenChange={() => undefined}
      selection={{ selectedKeyIds: ['key-17'], activeKeyId: 'key-17' }} issues={validateKeyboardLayout(value)}
      interactionActive={false} commit={() => 'noop'} {...entityProps} />)
    expect(overview).toContain('Style: 2 warnings')
    expect(overview).toContain('Switch: 1 warning')
  })

  it('initializes semantic tabs to Selection without Entity controls', () => {
    const value = layout()
    const html = renderToStaticMarkup(<KeyInspector layout={value} selection={{ selectedKeyIds: [] }}
      issues={[]} interactionActive={false} commit={() => 'noop'} {...entityProps} />)
    expect(html).toContain('role="tablist"')
    expect(html).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>Selected objects/)
    expect(html).toMatch(/role="tab"[^>]*aria-selected="false"[^>]*>Groups &amp; tags/)
    expect(html).not.toContain('New Group')
  })

  it.each([
    ['en', 'Details', 'Details target', 'Selected objects', 'Select keys or parts to edit their settings here.'],
    ['ja', '詳細', '詳細の対象', '選択中の\nオブジェクト', 'キーやパーツを選択すると、ここで設定を変更できます。'],
  ] as const)('keeps the %s Inspector title, accessible names, internal tab ids, and fixed selection label',
    (locale, title, target, selectionLabel, empty) => {
      for (const selectedKeyIds of [[], ['key-17'], ['key-17', 'key-18']] as const) {
        const value = layout()
        const html = renderToStaticMarkup(<I18nextProvider i18n={createAppI18n(locale)}><KeyInspector layout={value}
          selection={{ selectedKeyIds: [...selectedKeyIds], activeKeyId: selectedKeyIds.at(-1) }} issues={[]}
          interactionActive={false} commit={() => 'noop'} {...entityProps} /></I18nextProvider>)
        expect(html).toContain(`aria-label="${title}"`)
        expect(html).toContain(`aria-label="${target}"`)
        const relation = html.match(/role="tab"[^>]+id="([^"]+-selection-tab)"[^>]+aria-controls="([^"]+-selection-panel)"[^>]*>([^<]+)</)
        expect(relation?.[3]).toBe(selectionLabel)
        expect(html).toContain(`id="${relation?.[2]}" aria-labelledby="${relation?.[1]}"`)
        if (locale === 'ja') {
          expect(html).toContain('aria-label="選択中のオブジェクト"')
          expect(html).toMatch(/aria-label="グループ・タグ"[^>]*>グループ・\nタグ<\/button>/)
        } else {
          expect(html).toMatch(/aria-label="Groups &amp; tags"[^>]*>Groups &amp; tags<\/button>/)
        }
        if (selectedKeyIds.length === 0) expect(html).toContain(empty)
      }
    })

  it.each(['geometry', 'rotation', 'style', 'switch', 'legend', 'membership'] as const)('opens only %s in place, with no Back button', view => {
    const html = render(['key-17'], view)
    expect(html).not.toContain('Back to selected keys overview')
    // Every heading stays; only the open one is expanded, its content a region named by the heading.
    expect(html.match(/aria-expanded="true" aria-controls="[^"]+"><strong>/g)).toHaveLength(1)
    expect(html.match(/aria-expanded="false" aria-controls="[^"]+"><strong>/g)).toHaveLength(5)
    const open = html.match(/id="([^"]+)" aria-expanded="true" aria-controls="([^"]+)"/)!
    expect(html).toContain(`id="${open[2]}" class="inspector-accordion-panel" role="region" aria-labelledby="${open[1]}"`)
    if (view !== 'geometry') expect(html).not.toContain('aria-label="Position X (u)"')
    if (view !== 'legend') expect(html).not.toContain('aria-label="Legend text"')
    if (view !== 'membership') expect(html).not.toContain('aria-label="Group membership"')
  })

  it('puts X/Y/W/H, the secondary shape and stepped in one Geometry section, in that order', () => {
    const html = render(['key-17'], 'geometry')
    const order = ['aria-label="Position X (u)"', 'aria-label="Height (u)"', 'Add secondary shape', 'Stepped'].map(text => html.indexOf(text))
    expect(order.every(index => index >= 0)).toBe(true)
    expect([...order].sort((first, second) => first - second)).toEqual(order)
    expect(html).not.toContain('Shape details')
  })

  it('shows Multi Property sections and existing Membership in the multi-selection Overview', () => {
    const html = render(['key-17', 'key-18', 'key-19'])
    expect((html.match(/class="inspector-accordion-item"/g) ?? [])).toHaveLength(5)
    expect(html).toContain('<strong>Legend</strong>')
    expect(html).toContain('<strong>Membership</strong>')
    expect(html).toContain('<strong>Style</strong>')
    expect(html).not.toContain('<strong>Rotation</strong>')
  })

  it('uses the specific Japanese Membership section name while preserving English and field labels', () => {
    const jaOverview = render(['key-17'], 'overview', 'ja')
    expect(jaOverview).toContain('<strong>所属グループ・タグ</strong>')
    const jaDetail = render(['key-17'], 'membership', 'ja')
    expect(jaDetail).toContain('グループ所属')
    expect(jaDetail).toContain('タグ所属')

    const enOverview = render(['key-17'])
    expect(enOverview).toContain('<strong>Membership</strong>')
    expect(render(['key-17'], 'membership')).toContain('Group membership')
  })

  it.each([{ ids: ['key-17'] }, { ids: ['key-17', 'key-18', 'key-19'] }])('explains the Membership apply target for $ids', ({ ids }) => {
    const html = render(ids, 'membership')
    expect(html).toContain(ids.length === 1 ? 'Applies to the selected key.' : 'Applies to all 3 selected keys.')
    expect(html).not.toContain('New Group')
  })
})
