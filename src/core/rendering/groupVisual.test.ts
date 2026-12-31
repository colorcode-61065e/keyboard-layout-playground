import { describe, expect, it } from 'vitest'
import { computeSelectionBounds } from '../geometry/selection'
import { createDefaultGroup, createDefaultKey, createDefaultLayout } from '../model/defaults'
import { LEGEND_POSITIONS } from '../model/layout'
import type { KeyboardLayout } from '../model/layout'
import { computeGroupVisuals } from './groupVisual'
import { computeLayoutVisual } from './layoutVisual'
import { mixColor } from './color'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import { validateKeyboardLayout } from '../validation/layout'
import { LEGEND_FONT_PRESETS, legendFontRenderSpec } from '../../shared/legend-fonts/registry'
import type { LegendFontPreset } from '../../shared/legend-fonts/registry'
import { estimateTextWidthEm } from './textWidth'

function fixture(): KeyboardLayout {
  const layout = createDefaultLayout({ name: 'groups' })
  layout.groups = [createDefaultGroup('g', 'Main')]
  const key = createDefaultKey({ id: 'k', position: { x: 2, y: 3 }, primary: { width: 1, height: 1 } })
  key.groupId = 'g'
  key.legend.text.center = 'K'
  layout.keys = [key]
  return layout
}

it('centralizes the final Group visual tokens', () => {
  expect(DEFAULT_RENDER_TOKENS.group).toEqual({
    paddingX: .10, paddingTop: .32, paddingBottom: .10, cornerRadius: .08,
    strokeWidth: .015, strokeOpacity: .65, labelInsetX: .10, labelInsetY: .05,
    labelFontSize: .26, labelMinFontSize: .18,
  })
})

it('builds a one-Key padded World AABB and complete label visual', () => {
  const visual = computeGroupVisuals(fixture(), DEFAULT_RENDER_TOKENS)[0]
  expect(visual).toEqual({
    groupId: 'g', bounds: { x: 1.9, y: 2.68, width: 1.2, height: expect.closeTo(1.42, 12), radius: .08 },
    fill: '#F2EDF7', stroke: '#C9B5DD', strokeWidth: .015, strokeOpacity: .65,
    keyTheme: {
      surfaceColor: { value: '#F2EDF7', usedFallback: false },
      textColor: { value: '#4A1084', usedFallback: false },
      jewel: { baseColor: { value: '#F2EDF7', usedFallback: false },
        stoneColor: { value: '#E6DCEF', usedFallback: false }, rimColor: '#E0D4EB',
        glossColor: '#E9E1F1', specularColor: '#F2EDF7' },
    },
    label: { text: 'Main', x: 2, y: expect.closeTo(2.73, 12), fontSize: .26, color: '#4A1084',
      fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 400, fontStyle: 'normal',
      textAnchor: 'start', fontMetrics: { ascentEm: 1854 / 2048, descentEm: 434 / 2048 } },
  })
})

it.each([
  ['multiple', (layout: KeyboardLayout) => {
    const second = createDefaultKey({ id: 'second', position: { x: 4, y: 1 }, primary: { width: 2, height: 1 } })
    second.groupId = 'g'; layout.keys.push(second)
  }],
  ['secondary', (layout: KeyboardLayout) => {
    layout.keys[0] = { ...layout.keys[0], shape: { primary: { width: 1, height: 1 },
      secondary: { offsetX: -.5, offsetY: .25, width: 1.75, height: .5 }, stepped: true } }
  }],
  ['rotated', (layout: KeyboardLayout) => {
    layout.keys[0] = { ...layout.keys[0], rotation: 37 }
  }],
  ['negative and diagonal', (layout: KeyboardLayout) => {
    layout.keys[0] = { ...layout.keys[0], position: { x: -3, y: -2 } }
    const second = createDefaultKey({ id: 'second', position: { x: 1.5, y: 2.25 }, primary: { width: 1, height: 2 } })
    second.groupId = 'g'; layout.keys.push(second)
  }],
] as const)('uses Formal World Geometry for %s Group bounds', (_label, mutate) => {
  const layout = fixture(); mutate(layout)
  const before = structuredClone(layout)
  const formal = computeSelectionBounds(layout.keys)!
  const visual = computeGroupVisuals(layout, DEFAULT_RENDER_TOKENS)[0]
  expect(visual.bounds.x).toBeCloseTo(formal.minX - .10)
  expect(visual.bounds.y).toBeCloseTo(formal.minY - .32)
  expect(visual.bounds.width).toBeCloseTo(formal.maxX - formal.minX + .20)
  expect(visual.bounds.height).toBeCloseTo(formal.maxY - formal.minY + .42)
  expect(visual.bounds.radius).toBe(.08)
  expect(layout).toEqual(before)
})

it('derives opaque surface, stroke and label from valid or fallback Group color without mutation', () => {
  const valid = fixture(); valid.groups[0].color = '#123456'
  expect(computeGroupVisuals(valid, DEFAULT_RENDER_TOKENS)[0]).toMatchObject({
    fill: '#C4CCD5', stroke: '#123456', label: { color: '#104A84' },
  })
  const invalid = fixture(); invalid.groups[0].color = 'invalid'
  const before = structuredClone(invalid)
  expect(computeGroupVisuals(invalid, DEFAULT_RENDER_TOKENS)[0]).toMatchObject({
    fill: '#F2EDF7', stroke: '#C9B5DD', label: { color: '#4A1084' },
    keyTheme: { surfaceColor: { value: '#F2EDF7', usedFallback: true },
      textColor: { value: '#4A1084', usedFallback: true } },
  })
  expect(invalid).toEqual(before)
})

it.each([[0, '#FFFFFF'], [.25, '#F2EDF7'], [1, '#C9B5DD']] as const)(
  'uses layout editor groupOpacity=%s as white-to-Group surface mix', (opacity, expected) => {
  const layout = fixture(); layout.editor.groupOpacity = opacity
  const visual = computeGroupVisuals(layout, DEFAULT_RENDER_TOKENS)[0]
  expect(visual.fill).toBe(expected)
  expect(visual.keyTheme.surfaceColor.value).toBe(expected)
  })

it('allows the static Artwork groupOpacity override without changing editor settings', () => {
  const layout = fixture(); layout.editor.groupOpacity = .6
  expect(computeGroupVisuals(layout, DEFAULT_RENDER_TOKENS, { groupOpacity: .4 })[0].fill)
    .toBe(mixColor('#FFFFFF', '#C9B5DD', .4))
  expect(layout.editor.groupOpacity).toBe(.6)
})

it('omits all decoration for layout or Artwork showGroups=false', () => {
  const layout = fixture(); layout.editor.showGroups = false
  expect(computeGroupVisuals(layout, DEFAULT_RENDER_TOKENS)).toEqual([])
  layout.editor.showGroups = true
  expect(computeGroupVisuals(layout, DEFAULT_RENDER_TOKENS, { showGroups: false })).toEqual([])
  expect(computeGroupVisuals(layout, DEFAULT_RENDER_TOKENS, { showGroups: true })).toHaveLength(1)
})

it('omits empty Groups, missing references and empty names without synthetic data', () => {
  const layout = fixture()
  layout.groups.push({ id: 'empty', name: 'Empty', color: '#123456' })
  layout.keys[0].groupId = 'missing'
  expect(computeGroupVisuals(layout, DEFAULT_RENDER_TOKENS)).toEqual([])
  layout.keys[0].groupId = 'g'; layout.groups[0].name = ''
  const visual = computeGroupVisuals(layout, DEFAULT_RENDER_TOKENS)[0]
  expect(visual).not.toHaveProperty('label')
})

it('keeps layout.groups order and is deterministic without mutating any input', () => {
  const layout = fixture()
  layout.groups.push({ id: 'second', name: 'Second', color: '#ABCDEF' })
  const second = createDefaultKey({ id: 'second-key', position: { x: 5, y: 0 }, primary: { width: 1, height: 1 } })
  second.groupId = 'second'; layout.keys.push(second)
  const before = structuredClone(layout), tokensBefore = structuredClone(DEFAULT_RENDER_TOKENS)
  const first = computeGroupVisuals(layout, DEFAULT_RENDER_TOKENS)
  expect(first.map(group => group.groupId)).toEqual(['g', 'second'])
  expect(computeGroupVisuals(layout, DEFAULT_RENDER_TOKENS)).toEqual(first)
  expect(layout).toEqual(before)
  expect(DEFAULT_RENDER_TOKENS).toEqual(tokensBefore)
})

it('uses one Group surface regardless of Formal Standard Key color and restores Formal colors when hidden', () => {
  const layout = fixture()
  const second = createDefaultKey({ id: 'second', position: { x: 3.2, y: 3 }, primary: { width: 1, height: 1 } })
  layout.keys[0].keycapStyle = { profile: 'DCS', color: '#3366CC' }
  second.keycapStyle = { profile: 'DCS', color: '#C94747' }; second.groupId = 'g'; layout.keys.push(second)
  layout.groups[0].color = '#3566A8'
  const before = structuredClone(layout)
  const themed = computeLayoutVisual(layout)
  const themedColors = themed.keys.map(key => key.body.kind === 'standard' ? key.body.topColor.value : '')
  expect(themedColors).toEqual(['#CDD9E9', '#CDD9E9'])
  const hidden = computeLayoutVisual(layout, { showGroups: false })
  expect(hidden.groups).toEqual([])
  expect(hidden.keys.map(key => key.body.kind === 'standard' ? key.body.topColor.value : ''))
    .toEqual(['#3366CC', '#C94747'])
  expect(layout).toEqual(before)
})

it.each(['DCS', 'DSA', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const)(
  'preserves %s Profile geometry, outline and relief structure under Group theme', profile => {
    const layout = fixture()
    layout.keys[0].keycapStyle = { profile, color: '#C94747' }
    const themed = computeLayoutVisual(layout).keys[0].body
    const formal = computeLayoutVisual(layout, { showGroups: false }).keys[0].body
    if (themed.kind !== 'standard' || formal.kind !== 'standard') throw new Error()
    expect(themed.outer).toEqual(formal.outer)
    expect(themed.top).toEqual(formal.top)
    expect(themed.profile).toEqual(formal.profile)
    expect(themed.baseOutline).toEqual(formal.baseOutline)
    expect(themed.relief?.kind).toBe(formal.relief?.kind)
    if (themed.relief?.kind === 'raised' && formal.relief?.kind === 'raised') {
      expect(themed.relief.bodyShape).toEqual(formal.relief.bodyShape)
      expect(themed.relief.faceShape).toEqual(formal.relief.faceShape)
    }
  })

it.each(['DCS', 'OEM', 'DSA', 'SA', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const)(
  'uses the shared Deep Group Text Color for %s member Legends', profile => {
    const layout = fixture()
    layout.groups[0].color = '#EAB308'
    layout.keys[0].keycapStyle = { profile, color: '#C94747' }
    expect(computeLayoutVisual(layout).keys[0].legends[0].color)
      .toEqual({ value: '#8F6D05', usedFallback: false })
  })

it('overrides all 12 grouped Legend positions visually without mutating Formal colors, then restores them', () => {
  const layout = fixture()
  layout.groups[0].color = '#EAB308'
  layout.keys[0].legend.defaultColor = '#C02F40'
  layout.keys[0].legend.colors['top-left'] = '#2F5EC0'
  for (const position of LEGEND_POSITIONS) layout.keys[0].legend.text[position] = position
  const before = structuredClone(layout)
  const grouped = computeLayoutVisual(layout)
  expect(grouped.groups[0].label?.color).toBe('#8F6D05')
  expect(grouped.groups[0].keyTheme.textColor.value).toBe('#8F6D05')
  expect(grouped.keys[0].legends).toHaveLength(12)
  expect(grouped.keys[0].legends.every(legend => legend.color.value === '#8F6D05')).toBe(true)
  const ungrouped = computeLayoutVisual(layout, { showGroups: false })
  expect(ungrouped.keys[0].legends.find(legend => legend.position === 'top-left')?.color.value).toBe('#2F5EC0')
  expect(ungrouped.keys[0].legends.find(legend => legend.position === 'center')?.color.value).toBe('#C02F40')
  expect(layout).toEqual(before)
})

it('updates Legend visuals on Group change while keeping Formal Legend data unchanged', () => {
  const layout = fixture()
  layout.groups = [{ id: 'a', name: 'Yellow', color: '#EAB308' }, { id: 'b', name: 'Blue', color: '#3B82F6' }]
  layout.keys[0].groupId = 'a'
  layout.keys[0].legend.defaultColor = '#C02F40'
  const beforeLegend = structuredClone(layout.keys[0].legend)
  expect(computeLayoutVisual(layout).keys[0].legends[0].color.value).toBe('#8F6D05')
  layout.keys[0].groupId = 'b'
  expect(computeLayoutVisual(layout).keys[0].legends[0].color.value).toBe('#063A8D')
  expect(layout.keys[0].legend).toEqual(beforeLegend)
})

it('keeps invalid Formal Legend warnings while a Group Text Color visually overrides them', () => {
  const layout = fixture()
  layout.groups[0].color = '#EAB308'
  layout.keys[0].legend.defaultColor = 'invalid-legend-color'
  const before = structuredClone(layout)
  expect(computeLayoutVisual(layout).keys[0].legends[0].color.value).toBe('#8F6D05')
  expect(validateKeyboardLayout(layout).some(issue => issue.path.includes('.legend.defaultColor'))).toBe(true)
  expect(layout).toEqual(before)
})

it('derives stepped lower and wall colors from the themed Group surface', () => {
  const layout = fixture()
  layout.groups[0].color = '#3566A8'
  layout.keys[0] = { ...layout.keys[0], shape: { primary: { width: 1, height: 1 },
    secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped: true } }
  const body = computeLayoutVisual(layout).keys[0].body
  if (body.kind !== 'standard' || body.stepped === undefined) throw new Error()
  expect(body.topColor.value).toBe('#CDD9E9')
  expect(body.stepped.lowerColor).toBe(body.stepped.stepWall?.color)
  expect(body.stepped.lowerColor).not.toBe('#3566A8')
})

it('themes the complete JEWEL palette while preserving geometry and restores Formal colors when hidden', () => {
  const layout = fixture()
  layout.groups[0].color = '#A84444'
  layout.keys[0].keycapStyle = { profile: 'JEWEL', baseColor: '#303034', stoneColor: '#3566A8' }
  const before = structuredClone(layout)
  const themed = computeLayoutVisual(layout).keys[0].body
  const hidden = computeLayoutVisual(layout, { showGroups: false }).keys[0].body
  if (themed.kind !== 'jewel' || hidden.kind !== 'jewel') throw new Error()
  expect(themed.baseColor.value).toBe('#E9D0D0')
  expect(themed.stoneColor.value).toBe('#D6A6A6')
  expect(themed.rim.color).toBe('#CC9191')
  expect(themed.stone.gloss?.color).not.toBe(hidden.stone.gloss?.color)
  expect(themed.stone.specular?.color).not.toBe(hidden.stone.specular?.color)
  expect(themed.outer).toEqual(hidden.outer)
  expect(themed.top).toEqual(hidden.top)
  expect(themed.rim.silhouette).toEqual(hidden.rim.silhouette)
  expect(themed.outerOutline).toEqual(hidden.outerOutline)
  expect({ ...themed.stone, surface: undefined, gloss: undefined, specular: undefined })
    .toEqual({ ...hidden.stone, surface: undefined, gloss: undefined, specular: undefined })
  for (const role of ['gloss', 'specular'] as const) {
    const a = themed.stone[role]!, b = hidden.stone[role]!
    expect({ ...a, color: b.color, surface: b.surface }).toEqual(b)
    expect(a.surface?.stops.map(stop => ({ offset: stop.offset, opacity: stop.opacity })))
      .toEqual(b.surface?.stops.map(stop => ({ offset: stop.offset, opacity: stop.opacity })))
  }
  expect(hidden.baseColor.value).toBe('#303034')
  expect(hidden.stoneColor.value).toBe('#3566A8')
  expect(hidden.rim.color).toBe('#A88B3D')
  expect(computeLayoutVisual(layout).keys[0].legends[0].color)
    .toEqual({ value: '#841010', usedFallback: false })
  expect(layout).toEqual(before)
})

describe('the size of a group name', () => {
  const named = (name: string, mutate: (layout: KeyboardLayout) => void = () => {}, preset?: LegendFontPreset) => {
    const layout = fixture(); layout.groups[0].name = name; mutate(layout)
    const font = preset && legendFontRenderSpec(preset)
    const group = computeLayoutVisual(layout, { legendFont: font }).groups[0]
    return { group, label: group.label!, room: group.bounds.width - 2 * DEFAULT_RENDER_TOKENS.group.labelInsetX, em: estimateTextWidthEm(name, font?.widths) }
  }
  const wide = (width: number) => (layout: KeyboardLayout) => { layout.keys[0] = { ...layout.keys[0], shape: { primary: { width, height: 1 }, stepped: false } } }

  it.each(LEGEND_FONT_PRESETS)('$id: stays at .26u where the name fits, shrinks to fit, and never below .18u', preset => {
    expect(named('Fn', undefined, preset).label.fontSize).toBe(.26)
    let last = .26
    const sizes = Array.from({ length: 30 }, (_, index) => {
      const { label, room, em } = named('修'.repeat(index + 1), undefined, preset)
      expect(label.fontSize).toBeLessThanOrEqual(last)
      if (label.fontSize < .26 && label.fontSize > .18) expect(label.fontSize * em).toBeCloseTo(room, 12)
      if (label.fontSize === .26) expect(.26 * em).toBeLessThanOrEqual(room)
      if (label.fontSize === .18) expect(.18 * em).toBeGreaterThanOrEqual(room)
      return last = label.fontSize
    })
    expect(sizes.at(-1)).toBe(.18)
    expect(sizes.some(size => size > .18 && size < .26)).toBe(true)
  })

  it('goes by the width of the frame, also of a wide and of a rotated key', () => {
    const name = 'Arrows and right modifiers'
    expect(named(name).label.fontSize).toBe(.18)
    expect(named(name, wide(6)).label.fontSize).toBe(.26)
    const between = named(name, wide(2.5))
    expect(between.label.fontSize).toBeCloseTo(between.room / between.em, 12)
    // Turned by 45 degrees, a key of 1u is 1.41u wide.
    const turned = named('Modifiers', layout => { layout.keys[0] = { ...layout.keys[0], rotation: 45 } })
    expect(turned.room).toBeCloseTo(Math.SQRT2, 12)
    expect(turned.label.fontSize).toBe(.26)
    expect(named('Modifiers').label.fontSize).toBeLessThan(.26)
  })

  it('keeps a smaller name in the middle of the band', () => {
    const { label, group } = named('Arrows and right modifiers')
    expect(label.y - group.bounds.y).toBeCloseTo(.05 + (.26 - .18) / 2, 12)
    expect(label.x - group.bounds.x).toBeCloseTo(.10, 12)
  })
})
