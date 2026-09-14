import { describe, expect, it } from 'vitest'
import { createEmptyLegend } from '../../../core/model/defaults'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import { effectiveLegendValues, FRONT_LEGEND_POSITIONS, hasLegendPositionData,
  INITIAL_LEGEND_POSITION, LEGEND_POSITION_LABELS, legendTextareaKeyIntent, TOP_LEGEND_POSITIONS } from './legendEditorState'

describe('Legend Editor position/effective state', () => {
  it('starts each single-Key editor at Center and uses textarea-specific keyboard intent', () => {
    expect(INITIAL_LEGEND_POSITION).toBe('center')
    expect(legendTextareaKeyIntent('Enter', false, false)).toBe('none')
    expect(legendTextareaKeyIntent('Enter', true, false)).toBe('commit')
    expect(legendTextareaKeyIntent('Enter', false, true)).toBe('commit')
    expect(legendTextareaKeyIntent('Escape', false, false)).toBe('discard')
  })

  it('preserves the Formal 0..11 mapping exactly', () => {
    expect([...TOP_LEGEND_POSITIONS, ...FRONT_LEGEND_POSITIONS]).toEqual(LEGEND_POSITIONS)
    expect(LEGEND_POSITIONS.map(position => LEGEND_POSITION_LABELS[position])).toEqual([
      'Top left', 'Top center', 'Top right', 'Center left', 'Center', 'Center right',
      'Bottom left', 'Bottom center', 'Bottom right', 'Front left', 'Front center', 'Front right',
    ])
  })

  it('indicates text, color, size, kleHtml, and combined position data', () => {
    const legend = createEmptyLegend()
    legend.text['top-left'] = 'A'
    legend.colors['top-center'] = '#FF0000'
    legend.sizes['top-right'] = 5
    legend.kleHtml = { 'front-left': '<b>F</b>', center: '<i>C</i>' }
    legend.text.center = 'C'
    expect(LEGEND_POSITIONS.map(position => hasLegendPositionData(legend, position))).toEqual([
      true, true, true, false, true, false, false, false, false, true, false, false,
    ])
  })

  it('resolves effective color override -> default -> black without materializing it', () => {
    const legend = createEmptyLegend()
    expect(effectiveLegendValues(legend, 'center').color).toBe('#000000')
    legend.defaultColor = '#112233'
    expect(effectiveLegendValues(legend, 'center').color).toBe('#112233')
    legend.colors.center = '#445566'
    expect(effectiveLegendValues(legend, 'center').color).toBe('#445566')
    legend.colors.center = 'invalid'
    expect(effectiveLegendValues(legend, 'center').color).toBe('#112233')
    legend.defaultColor = 'invalid'
    expect(effectiveLegendValues(legend, 'center').color).toBe('#000000')
  })

  it('resolves effective size override -> default -> 3 and keeps custom Formal values untouched', () => {
    const legend = createEmptyLegend()
    expect(effectiveLegendValues(legend, 'center').size).toBe(3)
    legend.defaultSize = 9
    expect(effectiveLegendValues(legend, 'center').size).toBe(9)
    legend.sizes.center = 1
    expect(effectiveLegendValues(legend, 'center').size).toBe(1)
    legend.sizes.center = 2.5
    expect(effectiveLegendValues(legend, 'center').size).toBe(9)
    expect(legend.sizes.center).toBe(2.5)
    legend.defaultSize = 0
    expect(effectiveLegendValues(legend, 'front-center').size).toBe(3)
    expect(legend.defaultSize).toBe(0)
  })
})
