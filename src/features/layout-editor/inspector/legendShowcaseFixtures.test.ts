import { describe, expect, it } from 'vitest'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import { createLegendShowcaseCases } from './legendShowcaseFixtures'

describe('Phase 11B Showcase fixtures', () => {
  const cases = createLegendShowcaseCases()

  it('covers all positions, imported values, ISO, JEWEL, rotation, and selection guards', () => {
    expect(cases.map(item => item.id)).toEqual([
      'all-positions', 'imported-values', 'iso-enter', 'jewel', 'rotated', 'multi', 'none',
    ])
    const all = cases[0].layout.keys[0]
    expect(LEGEND_POSITIONS.map(position => all.legend.text[position])).toEqual([
      'TL', '⌘', '←', '無変換', 'Caps\nLock', 'かな', '  A  ', 'A   B', '<b>Esc</b>', 'FL', 'FC', 'FR',
    ])
  })

  it('keeps KLE HTML inert and imported Warning/custom values explicit', () => {
    const imported = cases.find(item => item.id === 'imported-values')!.layout.keys[0]
    expect(imported.legend).toMatchObject({ defaultColor: 'invalid\ncolor', defaultSize: 0,
      colors: { center: 'red' }, sizes: { center: 2.5 }, kleHtml: { center: '<i>Imported</i>' } })
  })

  it('uses the corrected ISO geometry and Primary-based Legend model', () => {
    const iso = cases.find(item => item.id === 'iso-enter')!.layout.keys[0]
    expect(iso.shape).toMatchObject({ primary: { width: 1.25, height: 2 },
      secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 } })
    expect(iso.legend.text).toEqual({ 'top-left': 'ISO', center: 'Enter', 'front-right': '↵' })
  })
})

