import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { KeyInspector } from './KeyInspector'

function layout() {
  const value = createDefaultLayout({ name: 'Inspector' })
  value.keys = [createDefaultKey({ id: 'key-17', position: { x: 0, y: 0 }, primary: { width: .89, height: 1 } }),
    createDefaultKey({ id: 'key-18', position: { x: 1, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'key-19', position: { x: 2, y: 0 }, primary: { width: 1, height: 1 } })]
  return value
}
const render = (selectedKeyIds: string[]) => {
  const value = layout()
  return renderToStaticMarkup(<KeyInspector layout={value}
    selection={{ selectedKeyIds, activeKeyId: selectedKeyIds.at(-1) }} issues={validateKeyboardLayout(value)}
    interactionActive={false} commit={() => 'noop'} />)
}

describe('Key Inspector selection contract', () => {
  it('shows only No key selected for Selection 0', () => {
    const html = render([])
    expect(html).toContain('No key selected')
    expect(html).not.toContain('Rotation (absolute)')
  })

  it('shows full Inspector and read-only ID for Selection 1', () => {
    const html = render(['key-17'])
    expect(html).toContain('Rotation (absolute)')
    expect(html).toContain('aria-label="Key ID"')
    expect(html).toContain('readOnly=""')
    expect(html).toContain('Legend')
    expect(html).not.toContain('Group')
    expect(html).not.toContain('Tag')
  })

  it('renders the fixed Top 9 + Front 3 picker with Center selected by default', () => {
    const html = render(['key-17'])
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
    const html = renderToStaticMarkup(<KeyInspector layout={value}
      selection={{ selectedKeyIds: ['key-17'], activeKeyId: 'key-17' }} issues={validateKeyboardLayout(value)}
      interactionActive={false} commit={() => 'noop'} />)
    expect(html).toContain('&lt;b&gt;Esc&lt;/b&gt;')
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('window.evil')
    expect(html).toContain('KLE HTML preserved')
    expect(html).toContain('Effective Color')
    expect(html).toContain('Effective Size')
    expect(html).toContain('Current custom value: 0')
    expect(html).toContain('Current custom value: 2.5')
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
      interactionActive commit={() => 'noop'} />)
    expect(html).toContain('Gesture active')
    expect((html.match(/disabled=""/g) ?? []).length).toBeGreaterThan(8)
  })

  it('renders raw invalid color and warnings without a picker fallback', () => {
    const value = layout()
    value.keys[0].keycapStyle = { profile: 'DSA', profileRow: 4, color: 'red' }
    value.keys[0].switchMount = 'mx'
    const html = renderToStaticMarkup(<KeyInspector layout={value}
      selection={{ selectedKeyIds: ['key-17'], activeKeyId: 'key-17' }} issues={validateKeyboardLayout(value)}
      interactionActive={false} commit={() => 'noop'} />)
    expect(html).toContain('value="red"')
    expect(html).not.toContain('aria-label="Color picker"')
    expect(html).toContain('Expected canonical #RRGGBB color')
    expect(html).toContain('This profile row is ignored by the current profile.')
    expect(html).toContain('Sub-unit width requires choc-v1 or choc-v2')
  })
})
