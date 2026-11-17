import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { EditorViewport } from '../viewport/EditorViewport'
import { PaletteDisclosure } from './PaletteDisclosure'
import { revealPalettePreset } from './paletteFocus'
import { appI18n } from '../../../shared/i18n/i18n'

const noop = () => undefined

describe('Key Palette disclosure', () => {
  it.each([
    ['ja', 'キーパレットからキーを追加', 'キー追加パレットを開閉'],
    ['en', 'Add keys from the Key Palette', 'Toggle key palette for adding keys'],
  ] as const)('names the visible action and disclosure accessibly in %s', async (locale, title, disclosure) => {
    await appI18n.changeLanguage(locale)
    try {
      const html = renderToStaticMarkup(<PaletteDisclosure documentSession={{}} initiallyOpen={false} disabled={false}
        onNavigate={noop} onCancel={noop}><span>Presets</span></PaletteDisclosure>)
      expect(html).toContain(`aria-label="${title}"`)
      expect(html).toContain(`aria-label="${disclosure}"`)
      expect(html).toContain(`class="palette-disclosure-label">${title}</span>`)
    } finally { await appI18n.changeLanguage('en') }
  })
  it.each([true, false])('exposes matching expanded state and isolated controlled region (%s)', open => {
    const html = renderToStaticMarkup(<PaletteDisclosure documentSession={{}} initiallyOpen={open} disabled={false}
      onNavigate={noop} onCancel={noop}><button type="button">Preset</button></PaletteDisclosure>)
    const controlled = html.match(/aria-controls="([^"]+)"/)![1]
    expect(html).toContain(`aria-expanded="${open}"`)
    expect(html).toContain(`id="${controlled}"`)
    expect(html).toContain('class="palette-chevron" aria-hidden="true"')
    expect(html).toContain('type="button"')
    expect(html).toContain('data-inspector-navigation="true" data-lifecycle-intent="true"')
    expect(html.includes('>Preset</button>')).toBe(open)
    expect(html.includes('hidden=""')).toBe(!open)
  })
  it('opens only empty initial Documents and keeps three Inspector tabs', () => {
    const layout = createDefaultLayout({ name: 'Empty' })
    const empty = renderToStaticMarkup(<EditorViewport layout={layout} showInspector />)
    expect(empty).toContain('aria-expanded="true"')
    expect(empty.match(/class="key-palette-preset"/g)).toHaveLength(12)
    layout.keys = [createDefaultKey({ id: 'key-1', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
    const filled = renderToStaticMarkup(<EditorViewport layout={layout} showInspector />)
    expect(filled).toContain('aria-expanded="false"')
    expect(filled).not.toContain('class="key-palette-preset"')
    expect(filled.match(/role="tab"/g)).toHaveLength(3)
  })
  it('does not collide control IDs across Editor instances', () => {
    const layout = createDefaultLayout({ name: 'Two editors' })
    const html = renderToStaticMarkup(<><EditorViewport layout={layout} /><EditorViewport layout={layout} /></>)
    const controls = [...html.matchAll(/aria-controls="([^"]+)"/g)].map(match => match[1])
    expect(controls).toHaveLength(6) // Document menu, Controls, and Palette in each Editor.
    expect(new Set(controls).size).toBe(6)
    for (const id of controls) expect(html).toContain(`id="${id}"`)
  })
})

describe('Keyboard focus reveal inside the native Palette rail', () => {
  it.each([
    { left: -24, right: 80, expected: -24 },
    { left: 290, right: 394, expected: 74 },
    { left: 20, right: 124, expected: undefined },
  ])('moves only the rail when a focused card needs revealing: $left', ({ left, right, expected }) => {
    const scrollBy = vi.fn()
    const rail = { scrollWidth: 1400, clientWidth: 320, scrollBy, getBoundingClientRect: () => ({ left: 0, right: 320 }) }
    revealPalettePreset({ parentElement: rail, getBoundingClientRect: () => ({ left, right }) } as unknown as HTMLButtonElement)
    if (expected === undefined) expect(scrollBy).not.toHaveBeenCalled()
    else expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ left: expected, behavior: 'instant' })
  })
  it('does not scroll the desktop grid', () => {
    const scrollBy = vi.fn()
    revealPalettePreset({ parentElement: { scrollWidth: 800, clientWidth: 800, scrollBy } } as unknown as HTMLButtonElement)
    expect(scrollBy).not.toHaveBeenCalled()
  })
})
