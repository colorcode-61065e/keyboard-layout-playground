import { describe, expect, it } from 'vitest'
import { commitKeyProperty } from '../../../core/editor/propertyTransaction'
import { createHistory } from '../../../core/editor/history'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { Key } from '../../../core/model/layout'
import { redoGeometry, undoGeometry } from '../move/document'
import { clearLegendPosition, setLegendDefaultColor, setLegendDefaultSize, setLegendPositionColor,
  setLegendPositionSize, setLegendText } from './legendOperations'

function key(): Key {
  const value = createDefaultKey({ id: 'legend-key', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  value.legend = { text: { center: 'F', 'top-left': 'TL' }, defaultColor: '#222222', defaultSize: 3,
    colors: { center: '#222222', 'top-right': '#FF0000' }, sizes: { center: 5, 'bottom-left': 1 },
    kleHtml: { center: '<b>F</b>', 'front-right': '<i>FR</i>' } }
  value.kleRoundTrip = { originalPosition: { x: 0, y: 0 }, originalRotation: { x: 0, y: 0, angle: 0 } }
  return value
}

function layout() {
  const value = createDefaultLayout({ name: 'Legend property' })
  value.keys = [key()]
  value.kleRoundTrip = { originalRows: [['F']] }
  value.tomlRunHints = [{ keyIds: ['legend-key'], direction: 'row', sourceOrder: 0 }]
  return value
}

describe('Legend immutable property operations', () => {
  it.each(['A\nB', ' ', '  A  ', 'A   B', '⌘ ← 無変換 かな', '<b>Esc</b>'])('preserves text verbatim: %j', text => {
    const source = key()
    const next = setLegendText(source.id, 'center', text).update(source)
    expect(next.legend.text.center).toBe(text)
    expect(next.legend.kleHtml?.center).toBeUndefined()
    expect(source.legend.text.center).toBe('F')
    expect(source.legend.kleHtml?.center).toBe('<b>F</b>')
  })

  it('deletes only text and same-position kleHtml for empty text', () => {
    const source = key()
    const next = setLegendText(source.id, 'center', '').update(source)
    expect(next.legend.text.center).toBeUndefined()
    expect(next.legend.kleHtml?.center).toBeUndefined()
    expect(next.legend.colors.center).toBe('#222222')
    expect(next.legend.sizes.center).toBe(5)
    expect(next.legend.kleHtml?.['front-right']).toBe('<i>FR</i>')
  })

  it('clears an HTML-only position when empty Plain Text is explicitly committed', () => {
    const source = key()
    const next = setLegendText(source.id, 'front-right', '').update(source)
    expect(next.legend.text['front-right']).toBeUndefined()
    expect(next.legend.kleHtml?.['front-right']).toBeUndefined()
  })

  it('preserves kleHtml on semantic text no-op', () => {
    const source = key()
    expect(setLegendText(source.id, 'center', 'F').update(source)).toBe(source)
    expect(source.legend.kleHtml?.center).toBe('<b>F</b>')
  })

  it('sets and unsets default color without materializing the renderer fallback', () => {
    const source = key()
    const black = setLegendDefaultColor(source.id, '#000000').update(source)
    expect(black.legend.defaultColor).toBe('#000000')
    const builtIn = setLegendDefaultColor(source.id, undefined).update(black)
    expect(builtIn.legend).not.toHaveProperty('defaultColor')
    expect(builtIn.legend.colors).toEqual(source.legend.colors)
  })

  it('retains raw invalid and multiline default/position colors', () => {
    const source = key()
    const defaultColor = setLegendDefaultColor(source.id, 'invalid\ncolor').update(source)
    const positionColor = setLegendPositionColor(source.id, 'center', '#XYZ').update(defaultColor)
    expect(positionColor.legend.defaultColor).toBe('invalid\ncolor')
    expect(positionColor.legend.colors.center).toBe('#XYZ')
    expect(positionColor.legend.kleHtml).toEqual(source.legend.kleHtml)
  })

  it('keeps an explicit same-as-default override and deletes only on Use default', () => {
    const source = key()
    const explicit = setLegendPositionColor(source.id, 'bottom-right', '#222222').update(source)
    expect(explicit.legend.colors['bottom-right']).toBe('#222222')
    const inherited = setLegendPositionColor(source.id, 'bottom-right', undefined).update(explicit)
    expect(inherited.legend.colors['bottom-right']).toBeUndefined()
  })

  it.each([0, 2.5, 10])('retains imported custom default size %s until explicitly changed', size => {
    const source = key()
    const custom = setLegendDefaultSize(source.id, size).update(source)
    expect(custom.legend.defaultSize).toBe(size)
    expect(setLegendDefaultSize(source.id, undefined).update(custom).legend.defaultSize).toBeUndefined()
  })

  it.each([1, 3, 5, 9, 2.5, 10])('sets position size %s without clamp or rounding', size => {
    const source = key()
    const next = setLegendPositionSize(source.id, 'front-left', size).update(source)
    expect(next.legend.sizes['front-left']).toBe(size)
    expect(next.legend.kleHtml).toEqual(source.legend.kleHtml)
  })

  it('clears all selected-position data in one candidate and preserves defaults/siblings', () => {
    const source = key()
    const next = clearLegendPosition(source.id, 'center').update(source)
    expect(next.legend.text.center).toBeUndefined()
    expect(next.legend.colors.center).toBeUndefined()
    expect(next.legend.sizes.center).toBeUndefined()
    expect(next.legend.kleHtml?.center).toBeUndefined()
    expect(next.legend.defaultColor).toBe('#222222')
    expect(next.legend.defaultSize).toBe(3)
    expect(next.legend.text['top-left']).toBe('TL')
    expect(source.legend.text.center).toBe('F')
  })
})

describe('Legend Property transaction integration', () => {
  it.each([
    setLegendText('legend-key', 'center', 'G'),
    setLegendDefaultColor('legend-key', '#123456'),
    setLegendPositionColor('legend-key', 'center', '#654321'),
    setLegendDefaultSize('legend-key', 9),
    setLegendPositionSize('legend-key', 'center', 1),
    clearLegendPosition('legend-key', 'center'),
  ])('commits each explicit command as one shared History entry', operation => {
    const result = commitKeyProperty(layout(), createHistory(), operation)
    expect(result.status).toBe('committed')
    expect(result.history.past).toHaveLength(1)
  })

  it('keeps no-op/draft-only position selection out of History and preserves kleHtml', () => {
    const source = layout()
    const result = commitKeyProperty(source, createHistory(), setLegendText('legend-key', 'center', 'F'))
    expect(result.status).toBe('noop')
    expect(result.history.past).toEqual([])
    expect(result.layout.keys[0].legend.kleHtml?.center).toBe('<b>F</b>')
  })

  it('commits invalid colors as Warnings without normalization', () => {
    const result = commitKeyProperty(layout(), createHistory(), setLegendPositionColor('legend-key', 'center', 'red'))
    expect(result.status).toBe('committed')
    expect(result.layout.keys[0].legend.colors.center).toBe('red')
    expect(result.issues).toContainEqual(expect.objectContaining({ severity: 'warning', code: 'color.non_canonical',
      path: 'keys[0].legend.colors.center' }))
  })

  it('preserves KLE sources, revalidates Run Hints, and restores kleHtml with Undo/Redo', () => {
    const source = layout()
    const applied = commitKeyProperty(source, createHistory(), setLegendText('legend-key', 'center', 'G'))
    expect(applied.layout.kleRoundTrip).toBe(source.kleRoundTrip)
    expect(applied.layout.keys[0].kleRoundTrip).toBe(source.keys[0].kleRoundTrip)
    expect(applied.layout.tomlRunHints).toBeUndefined()
    const undone = undoGeometry(applied.layout, applied.history)
    expect(undone.layout.keys[0].legend.kleHtml?.center).toBe('<b>F</b>')
    const redone = redoGeometry(undone.layout, undone.history)
    expect(redone.layout.keys[0].legend.text.center).toBe('G')
    expect(redone.layout.keys[0].legend.kleHtml?.center).toBeUndefined()
  })

  it('never mutates the input Key, nested Legend maps, or prior History snapshot', () => {
    const source = layout()
    const beforeLegend = source.keys[0].legend
    const beforeText = beforeLegend.text
    const first = commitKeyProperty(source, createHistory(), setLegendText('legend-key', 'center', 'G'))
    const historyBeforeSecond = first.history.past[0]
    const second = commitKeyProperty(first.layout, first.history, setLegendPositionSize('legend-key', 'center', 9))
    expect(source.keys[0].legend).toBe(beforeLegend)
    expect(source.keys[0].legend.text).toBe(beforeText)
    expect(source.keys[0].legend.text.center).toBe('F')
    expect(first.layout.keys[0].legend.sizes.center).toBe(5)
    expect(first.history.past[0]).toBe(historyBeforeSecond)
    expect(second.layout.keys[0].legend.sizes.center).toBe(9)
  })
})
