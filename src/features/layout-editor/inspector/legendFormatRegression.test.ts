import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { commitKeyProperty } from '../../../core/editor/propertyTransaction'
import { createHistory } from '../../../core/editor/history'
import { exportKle } from '../../../core/io/kle/export'
import { importKle } from '../../../core/io/kle/import'
import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { setLegendDefaultColor, setLegendDefaultSize, setLegendPositionColor,
  setLegendPositionSize, setLegendText } from './legendOperations'

function fixture() {
  const layout = createDefaultLayout({ name: 'Legend format regression' })
  layout.keys = [createDefaultKey({ id: 'legend-format', position: { x: 0, y: 0 },
    primary: { width: 2, height: 1.5 } })]
  delete layout.keys[0].legend.defaultSize // Existing unset document.
  return layout
}

function commitSequence() {
  let layout = fixture()
  let history = createHistory()
  const operations = [
    setLegendText('legend-format', 'center', 'Caps\nLock'),
    setLegendText('legend-format', 'top-left', '⌘  無変換'),
    setLegendDefaultColor('legend-format', '#223344'),
    setLegendPositionColor('legend-format', 'top-left', '#884466'),
    setLegendDefaultSize('legend-format', 3),
    setLegendPositionSize('legend-format', 'center', 5),
  ]
  for (const operation of operations) {
    const result = commitKeyProperty(layout, history, operation)
    expect(result.status).toBe('committed')
    layout = result.layout
    history = result.history
  }
  delete layout.keys[0].legend.defaultSize // Existing unset document.
  return layout
}

describe('Legend GUI format/rendering regressions', () => {
  it('round-trips a detailed GUI-created Legend through canonical TOML', () => {
    const source = commitSequence()
    const exported = exportToml(source)
    expect(exported.ok).toBe(true)
    if (!exported.ok) return
    const imported = importToml(exported.text)
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    expect(imported.layout.keys[0].legend).toEqual(source.keys[0].legend)
  })

  it('round-trips representative single-line text/color/size through existing KLE adapters', () => {
    let source = fixture()
    for (const operation of [setLegendText('legend-format', 'center', '⌘ Esc'),
      setLegendDefaultColor('legend-format', '#223344'), setLegendDefaultSize('legend-format', 5)]) {
      const result = commitKeyProperty(source, createHistory(), operation)
      expect(result.status).toBe('committed')
      source = result.layout
    }
    const exported = exportKle(source)
    expect(exported.ok).toBe(true)
    if (!exported.ok) return
    const imported = importKle(exported.text)
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    expect(imported.layout.keys[0].legend.text.center).toBe('⌘ Esc')
    expect(imported.layout.keys[0].legend.defaultColor).toBe('#223344')
    expect(imported.layout.keys[0].legend.defaultSize).toBe(5)
  })

  it('keeps multiline as the existing KLE Export boundary Error', () => {
    const exported = exportKle(commitSequence())
    expect(exported.ok).toBe(false)
    if (exported.ok) return
    expect(exported.issues).toContainEqual(expect.objectContaining({
      code: 'kle.export.legend_newline_unrepresentable', severity: 'error',
    }))
  })

  it('maps all twelve Formal positions to Renderer positions in fixed order', () => {
    const layout = fixture()
    for (const position of LEGEND_POSITIONS) layout.keys[0].legend.text[position] = position
    expect(computeLayoutVisual(layout).keys[0].legends.map(legend => legend.position)).toEqual(LEGEND_POSITIONS)
  })

  it('renders Unicode, whitespace, newline, and HTML-like text as SVG plain text only', () => {
    const layout = fixture()
    layout.keys[0].legend.text = { 'top-left': '  ⌘  ', center: 'Caps\nLock', 'bottom-right': '<b>Esc</b>' }
    const html = renderToStaticMarkup(createElement('svg', null,
      createElement(LayoutArtwork, { visual: computeLayoutVisual(layout), resourceNamespace: 'legend-regression' })))
    expect(html).toContain('xml:space="preserve"')
    expect(html).toContain('  ⌘  ')
    expect(html).toContain('>Caps</tspan>')
    expect(html).toContain('>Lock</tspan>')
    expect(html).toContain('&lt;b&gt;Esc&lt;/b&gt;')
    expect(html).not.toContain('<b>Esc</b>')
  })
})
