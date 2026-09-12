import { expect, it } from 'vitest'
import { createDefaultKey } from '../model/defaults'
import type { KeycapStyle, LegendPosition } from '../model/layout'
import { computeKeyVisual } from './keyVisual'
import { legendSizeToU } from './legendLayout'
import { DEFAULT_RENDER_TOKENS } from './tokens'

const cornerPositions = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const
const previousTokens = { ...DEFAULT_RENDER_TOKENS,
  legend: { ...DEFAULT_RENDER_TOKENS.legend, padding: .04 },
  jewel: { ...DEFAULT_RENDER_TOKENS.jewel,
    specular: { ...DEFAULT_RENDER_TOKENS.jewel.specular, majorSize: .09 } } }

function key(profile: KeycapStyle['profile'] = 'DCS', width = 1, position: LegendPosition = 'top-left') {
  const value = createDefaultKey({ id: profile + '-' + width + '-' + position, profile,
    position: { x: 0, y: 0 }, primary: { width, height: width } })
  value.legend.text[position] = position
  value.legend.defaultSize = 3
  if (profile === 'DCS') value.keycapStyle.profileRow = 3
  return value
}

it('uses the Revised Legend and JEWEL token values', () => {
  expect(DEFAULT_RENDER_TOKENS.legend.padding).toBe(.05)
  expect(DEFAULT_RENDER_TOKENS.legend.frontHorizontalPadding).toBe(.04)
  expect(DEFAULT_RENDER_TOKENS.jewel.specular.majorSize).toBe(.135)
})

it.each(cornerPositions)('insets Revised %s exactly 0.05u from the visible Top Surface', position => {
  const visual = computeKeyVisual(key('DCS', 1, position))
  if (visual.body.kind !== 'standard') throw new Error()
  const legend = visual.legends[0]
  const left = position.endsWith('left')
  const top = position.startsWith('top')
  expect(legend.x).toBeCloseTo(left ? visual.body.primaryTop.minX + .05 : visual.body.primaryTop.maxX - .05)
  expect(top ? legend.blockTop : legend.blockTop + legend.blockHeight)
    .toBeCloseTo(top ? visual.body.primaryTop.minY + .05 : visual.body.primaryTop.maxY - .05)
})

it('keeps center Legend centered when Top padding changes', () => {
  const value = key('DCS', 1, 'center')
  const baseline = computeKeyVisual(value, previousTokens).legends[0]
  const revised = computeKeyVisual(value).legends[0]
  expect(revised.x).toBeCloseTo(baseline.x, 14)
  expect(revised.blockTop).toBeCloseTo(baseline.blockTop, 14)
  expect(revised.lines[0].centerY).toBeCloseTo(baseline.lines[0].centerY, 14)
  expect({ ...revised, x: baseline.x, blockTop: baseline.blockTop,
    lines: [{ ...revised.lines[0], centerY: baseline.lines[0].centerY }] }).toEqual(baseline)
})

it.each(['front-left', 'front-center', 'front-right'] as const)('keeps %s independent from Top legendPadding', position => {
  const value = key('DCS', 1, position)
  value.legend.sizes[position] = 9
  const baseline = computeKeyVisual(value, previousTokens).legends[0]
  const revised = computeKeyVisual(value).legends[0]
  expect(revised).toEqual(baseline)
})

it.each([
  ['DCS', .85], ['DCS', .9], ['LAK', .85], ['LAK', .9], ['CHICKLET', .85], ['FLAT', .9],
] as const)('%s %su produces valid finite corner Legend layout without auto-fitting', (profile, width) => {
  const value = key(profile, width)
  for (const position of cornerPositions) value.legend.text[position] = position
  const before = structuredClone(value)
  const visual = computeKeyVisual(value)
  expect(visual.legends).toHaveLength(4)
  for (const legend of visual.legends) {
    expect([legend.x, legend.blockTop, legend.blockHeight, ...legend.lines.map(line => line.centerY)]
      .every(Number.isFinite)).toBe(true)
    expect(legend.fontSize).toBe(legendSizeToU(3))
  }
  expect(computeKeyVisual(value)).toEqual(visual)
  expect(value).toEqual(before)
})

it.each(['#D8C3E8', '#8A63A8', '#3B2948'])('enlarges %s JEWEL specular only, by 1.5x on both axes', stoneColor => {
  const value = key('JEWEL')
  value.keycapStyle = { profile: 'JEWEL', baseColor: '#303034', stoneColor }
  const before = structuredClone(value)
  const baseline = computeKeyVisual(value, previousTokens).body
  const revised = computeKeyVisual(value).body
  if (baseline.kind !== 'jewel' || revised.kind !== 'jewel') throw new Error()
  expect(revised.stone.specular!.radiusX).toBeCloseTo(baseline.stone.specular!.radiusX * 1.5, 14)
  expect(revised.stone.specular!.radiusY).toBeCloseTo(baseline.stone.specular!.radiusY * 1.5, 14)
  expect(revised.stone.specular!.radiusY / revised.stone.specular!.radiusX)
    .toBeCloseTo(baseline.stone.specular!.radiusY / baseline.stone.specular!.radiusX, 14)
  expect({ ...revised.stone.specular, radiusX: baseline.stone.specular!.radiusX,
    radiusY: baseline.stone.specular!.radiusY }).toEqual(baseline.stone.specular)
  expect(revised.stone.gloss).toEqual(baseline.stone.gloss)
  expect(revised.rim).toEqual(baseline.rim)
  expect({ ...revised.stone, specular: baseline.stone.specular }).toEqual(baseline.stone)
  expect(revised.outer).toEqual(baseline.outer)
  expect(revised.top).toEqual(baseline.top)
  expect(computeKeyVisual(value).body).toEqual(revised)
  expect(value).toEqual(before)
})
