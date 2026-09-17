import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { createDefaultKey, createDefaultLayout, createEmptyLegend } from '../model/defaults'
import { LEGEND_POSITIONS } from '../model/layout'
import type { StandardKeycapProfile } from '../model/layout'
import { resolveLegendColor, resolveRenderColor } from './color'
import { computeKeyVisual } from './keyVisual'
import { computeLayoutVisual } from './layoutVisual'
import { computeLegendLayout, legendSizeToU, resolveLegendSize } from './legendLayout'
import { resolveEffectiveProfileRow, resolveProfileVisual } from './profileVisual'
import { computeSilhouette } from './silhouette'
import { DEFAULT_RENDER_TOKENS } from './tokens'

const key = (profile: StandardKeycapProfile | 'JEWEL' = 'DCS', width = 1, height = 1) =>
  createDefaultKey({ id: 'k', profile, position: { x: 0, y: 0 }, primary: { width, height } })
function freeze<T>(value: T): T {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value) }
  return value
}
describe('render color', () => {
  it.each(['#123456', '#aBcDeF', '#000000', '#FFFFFF'])('accepts exact six-digit hex %s', c => {
    expect(resolveRenderColor(c, '#FFFFFF')).toEqual({ value: c, usedFallback: false })
  })
  it.each(['#fff', 'red', '#12345678', ' #123456', '#12345G', '#123456\n', '#123456\r\n', '', undefined])('falls back for %s', c => {
    expect(resolveRenderColor(c, '#F5F3ED')).toEqual({ value: '#F5F3ED', usedFallback: true })
  })
  it('resolves position, default, black in order', () => {
    const l = createEmptyLegend()
    l.colors.center = '#ABCDEF'; l.defaultColor = '#112233'
    expect(resolveLegendColor(l, 'center').value).toBe('#ABCDEF')
    l.colors.center = 'bad'
    expect(resolveLegendColor(l, 'center').value).toBe('#112233')
    l.defaultColor = 'bad'
    expect(resolveLegendColor(l, 'center').value).toBe('#000000')
  })
  it.each([['bad', '#123456', '#303034', '#123456'], ['#654321', 'bad', '#654321', '#8A63A8'], ['bad', 'bad', '#303034', '#8A63A8']])('independently resolves jewel %s / %s', (base, stone, expectedBase, expectedStone) => {
    const k = key('JEWEL'); k.keycapStyle = { profile: 'JEWEL', baseColor: base, stoneColor: stone }
    const before = structuredClone(k)
    const visual = computeKeyVisual(freeze(k)).body
    if (visual.kind !== 'jewel') throw new Error('Expected jewel')
    expect(visual.baseColor.value).toBe(expectedBase); expect(visual.stoneColor.value).toBe(expectedStone)
    expect(k).toEqual(before)
  })
  it('derives identical visuals from invalid colors and their effective fallback', () => {
    const k = key(); k.keycapStyle = { profile: 'DCS', color: 'bad' }
    const bad = computeKeyVisual(k).body
    const good = computeKeyVisual(key()).body
    if (bad.kind !== 'standard' || good.kind !== 'standard') throw new Error()
    expect({ ...bad, topColor: good.topColor }).toEqual(good)
    expect(bad.topColor).toEqual({ value: '#F5F3ED', usedFallback: true })
  })
  it('resolves all specified fallback tokens including background without writing them back', () => {
    expect(DEFAULT_RENDER_TOKENS.colors).toEqual({ standard: '#F5F3ED', jewelBase: '#303034', jewelStone: '#8A63A8',
      legend: '#000000', background: '#E8E8E8', group: '#C9B5DD', tag: '#FFFFFF' })
    const l = createDefaultLayout({ name: 'invalid' }); l.appearance.backgroundColor = 'bad'
    expect(computeLayoutVisual(freeze(l)).background.value).toBe('#E8E8E8')
    expect(l.appearance.backgroundColor).toBe('bad')
  })
})
const profiles = [
  ['DCS', .025, .10, .050, .045, 'cylindrical', 'sculpted', 'none', 0],
  ['OEM', .025, .10, .050, .045, 'cylindrical', 'sculpted', 'none', 0],
  ['DSA', .025, .10, .055, .080, 'spherical', 'uniform', 'none', -.030],
  ['SA', .025, .10, .055, .080, 'spherical', 'sculpted', 'none', 0],
  ['CHICKLET', .050, .02, .070, .060, 'flat', 'uniform', 'none', 0],
  ['FLAT', .025, .02, .040, .040, 'plain', 'uniform', 'none', 0],
  ['DOYS', .025, .10, .070, .090, 'spherical', 'uniform', 'raised', 0],
  ['LAK', .025, .11, .045, .050, 'cylindrical', 'uniform', 'raised', 0],
  ['LCK', .025, .08, .060, .090, 'spherical', 'uniform', 'concave-spherical', 0],
] as const
describe('profiles', () => {
  it.each(profiles)('%s base spec', (p, capInset, topInset, outerRadius, topRadius, surface, rowMode, surfaceRelief, topShiftY) => {
    expect(DEFAULT_RENDER_TOKENS.profiles[p]).toEqual({ capInset, topInsetX: topInset, topInsetY: topInset, outerRadius, topRadius,
      surface, surfaceRelief, rowMode, topShiftY })
  })
  it.each(['DCS', 'OEM', 'SA'] as const)('%s uses R1 only as the renderer visual fallback for an unset row', p => {
    const k = freeze(key(p)), before = structuredClone(k)
    const explicit = structuredClone(k)
    explicit.keycapStyle.profileRow = 1
    expect(resolveEffectiveProfileRow(p)).toBe(1)
    expect(resolveProfileVisual(p)).toEqual(resolveProfileVisual(p, 1))
    expect(computeKeyVisual(k)).toEqual(computeKeyVisual(explicit))
    expect(k.keycapStyle.profileRow).toBeUndefined()
    expect(k).toEqual(before)
  })
  it.each([
    ['DCS', 1, -.040], ['DCS', 2, -.020], ['DCS', 3, 0], ['DCS', 4, .030], ['DCS', 5, -.055],
    ['OEM', 1, -.050], ['OEM', 2, -.030], ['OEM', 3, 0], ['OEM', 4, .040],
    ['SA', 1, -.060], ['SA', 2, -.030], ['SA', 3, 0], ['SA', 4, .050],
  ] as const)('%s R%s changes only top shift', (p, row, topShiftY) => {
    expect(resolveProfileVisual(p, row)).toEqual({ ...DEFAULT_RENDER_TOKENS.profiles[p], topShiftY })
    const k = key(p)
    const before = computeKeyVisual(k, { ...DEFAULT_RENDER_TOKENS, profileRowFallbacks: {} })
    k.keycapStyle.profileRow = row; const shape = structuredClone(k.shape)
    const after = computeKeyVisual(freeze(k))
    expect(after.body.outer).toEqual(before.body.outer)
    expect(after.body.primaryTop.minY - before.body.primaryTop.minY).toBeCloseTo(topShiftY)
    expect(k.shape).toEqual(shape)
  })
  it.each(['DSA', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const)('%s ignores rows', p => {
    for (const row of [1, 3, 5, -1, 1.5, 99]) expect(resolveProfileVisual(p, row)).toEqual(resolveProfileVisual(p))
  })
  it.each([['DCS', 6], ['OEM', 5], ['SA', 5], ['DCS', 1.5], ['OEM', NaN], ['SA', -1]] as const)('%s ignores unsupported %s', (p, row) => {
    expect(resolveEffectiveProfileRow(p, row)).toBeUndefined()
    expect(resolveProfileVisual(p, row)).toEqual(DEFAULT_RENDER_TOKENS.profiles[p])
    const k = key(p); k.keycapStyle.profileRow = row
    const rawBase = computeKeyVisual(key(p), { ...DEFAULT_RENDER_TOKENS, profileRowFallbacks: {} })
    expect(computeKeyVisual(k)).toEqual(rawBase)
    expect(k.keycapStyle.profileRow).toBe(row)
  })
  it('keeps DSA uniform while shifting every visible Top and Legend by -0.030u', () => {
    const mutable = key('DSA'); mutable.legend.text['top-left'] = 'A'
    const k = freeze(mutable)
    const centeredTokens = { ...DEFAULT_RENDER_TOKENS, profiles: { ...DEFAULT_RENDER_TOKENS.profiles,
      DSA: { ...DEFAULT_RENDER_TOKENS.profiles.DSA, topShiftY: 0 } } }
    const centered = computeKeyVisual(k, centeredTokens)
    const shifted = computeKeyVisual(k)
    if (centered.body.kind !== 'standard' || shifted.body.kind !== 'standard') throw new Error()
    expect(shifted.body.profile.rowMode).toBe('uniform')
    expect(shifted.body.profile.topShiftY).toBe(-.030)
    expect(shifted.body.profile.topShiftY).toBe(DEFAULT_RENDER_TOKENS.rows.SA?.[2]?.topShiftY)
    expect(shifted.body.outer).toEqual(centered.body.outer)
    expect(shifted.body.primaryTop.maxX - shifted.body.primaryTop.minX)
      .toBe(centered.body.primaryTop.maxX - centered.body.primaryTop.minX)
    expect(shifted.body.primaryTop.minY - centered.body.primaryTop.minY).toBeCloseTo(-.030)
    expect(shifted.legends[0].blockTop - centered.legends[0].blockTop).toBeCloseTo(-.030)
    for (const row of [1, 4, 99]) expect(resolveProfileVisual('DSA', row)).toEqual(resolveProfileVisual('DSA'))
    expect(k.keycapStyle.profileRow).toBeUndefined()
  })
})
describe('local visual geometry', () => {
  it.each([['DCS', .75], ['OEM', .75], ['DSA', .75], ['SA', .75], ['CHICKLET', .86], ['FLAT', .91], ['DOYS', .70], ['LAK', .68], ['LCK', .79]] as const)('%s primary top dimensions', (profile, size) => {
    const top = computeKeyVisual(key(profile)).body.primaryTop
    expect(top.maxX - top.minX).toBeCloseTo(size)
    expect(top.maxY - top.minY).toBeCloseTo(size)
  })
  it('zero visual inset preserves the union and corner-touching contours', () => {
    const k = key()
    k.shape.secondary = { offsetX: 1, offsetY: 1, width: 1, height: 1 }
    const silhouette = computeSilhouette(k.shape, 0, 0, .05)
    expect(silhouette.contours).toHaveLength(2)
    expect(silhouette.contours.every(c => c.length === 4)).toBe(true)
    expect(silhouette.roundedContours.flat().every(c => Number.isFinite(c.entry.x) && Number.isFinite(c.exit.y))).toBe(true)
  })
  it.each([.85, .9, 1, 1.25, 2, 6.25])('%su dimensions', w => {
    const body = computeKeyVisual(key('DCS', w)).body
    expect(body.primaryOuter.maxX - body.primaryOuter.minX).toBeCloseTo(w - .05)
    expect(body.primaryTop.maxX - body.primaryTop.minX).toBeCloseTo(w - .25)
    expect(body.outer.contours).toHaveLength(1); expect(body.outer.contours[0]).toHaveLength(4)
  })
  it('local visual is independent of world position and rotation', () => {
    const k = key(); const before = computeKeyVisual(k)
    const moved = { ...k, position: { x: -12.375, y: -9.8 }, rotation: -25 }
    const after = computeKeyVisual(moved)
    expect(after.body).toEqual(before.body); expect(after.legends).toEqual(before.legends)
    expect(after.rotation).toBe(335)
  })
  it('ISO union has one six-corner silhouette with no internal rectangle outline', () => {
    const k = key('DCS', 1.25, 2)
    k.keycapStyle.profileRow = 3
    k.shape.secondary = { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }
    const body = computeKeyVisual(k).body
    if (body.kind !== 'standard' || body.top.kind !== 'silhouette') throw new Error()
    for (const surface of [body.outer, body.top.silhouette]) {
      expect(surface.contours).toHaveLength(1); expect(surface.contours[0]).toHaveLength(6)
    }
    expect(body.outer.contours[0]).toContainEqual({ x: .025, y: .975 })
    expect(body.top.silhouette.contours[0]).toContainEqual({ x: .125, y: .875 })
    expect(body.primaryTop.minX).toBe(.125)
  })
  it('edge-touching rectangles join before inset', () => {
    const k = key()
    k.shape.secondary = { offsetX: 1, offsetY: 0, width: 1, height: 1 }
    const body = computeKeyVisual(k).body
    expect(body.outer.contours).toHaveLength(1); expect(body.outer.contours[0]).toHaveLength(4)
    expect(body.outer.contours[0]).toContainEqual({ x: 1.975, y: .025 })
  })
  it('contained secondary does not add seams; disjoint secondary remains disjoint', () => {
    const k = key(); const original = computeKeyVisual(k).body.outer
    k.shape.secondary = { offsetX: .2, offsetY: .2, width: .5, height: .5 }
    expect(computeKeyVisual(k).body.outer).toEqual(original)
    k.shape.secondary.offsetX = 2
    expect(computeKeyVisual(k).body.outer.contours).toHaveLength(2)
  })
  it('small positive geometry yields no inverted visual shape or Formal mutation', () => {
    const k = freeze(key('DCS', .01, .01))
    const body = computeKeyVisual(k).body
    expect(body.outer.contours).toEqual([])
    expect(body.primaryTop.maxX).toBe(body.primaryTop.minX)
    expect(k.shape.primary.width).toBe(.01)
  })
  it('stepped remains unchanged and does not invent geometry without Secondary', () => {
    const k = key(); const ordinary = computeKeyVisual(k)
    k.shape.stepped = true
    expect(computeKeyVisual(freeze(k))).toEqual(ordinary)
  })
  it('union is invariant under Primary/Secondary rectangle decomposition for a rectangular cap', () => {
    fc.assert(fc.property(fc.double({ min: .5, max: 3, noNaN: true }), fc.double({ min: .5, max: 3, noNaN: true }), (a, b) => {
      const shape = { primary: { width: a, height: 1 }, secondary: { offsetX: a, offsetY: 0, width: b, height: 1 }, stepped: false }
      const union = computeSilhouette(shape, .025, .025, .05)
      const whole = computeSilhouette({ primary: { width: a + b, height: 1 }, stepped: false }, .025, .025, .05)
      expect(union).toEqual(whole)
    }))
  })
})
describe('JEWEL', () => {
  it('uses prescribed base, stone ratio, squash, rim, primary center and colors', () => {
    const body = computeKeyVisual(key('JEWEL')).body
    if (body.kind !== 'jewel') throw new Error()
    expect(body.primaryOuter.maxX - body.primaryOuter.minX).toBeCloseTo(.945)
    expect(body.stone.radiusX * 2).toBeCloseTo(.945 * .667)
    expect(body.stone.radiusY / body.stone.radiusX).toBe(.92)
    expect(body.stone.center).toEqual({ x: .5, y: .47 })
    expect(body.rim).toMatchObject({ color: '#A88B3D', width: .022 })
    expect(body.stone.surface.stops[1].color).toBe('#8A63A8')
  })
  it('ignores row and uses Primary center even with secondary', () => {
    const k = key('JEWEL'); const before = computeKeyVisual(k)
    k.keycapStyle.profileRow = 5; expect(computeKeyVisual(k)).toEqual(before)
    k.shape.secondary = { offsetX: -1, offsetY: -.5, width: 2, height: 1 }
    const body = computeKeyVisual(k).body
    if (body.kind !== 'jewel') throw new Error()
    expect(body.stone.center).toEqual({ x: .5, y: .47 })
  })
  it.each(['#D8C3E8', '#8A63A8', '#3B2948'])('adds deterministic left-top gloss and specular without changing %s stone geometry', stoneColor => {
    const k = key('JEWEL'); k.keycapStyle = { profile: 'JEWEL', baseColor: '#303034', stoneColor }
    const before = structuredClone(k)
    const tokens = freeze(structuredClone(DEFAULT_RENDER_TOKENS))
    const body = computeKeyVisual(freeze(k), tokens).body
    const plainTokens = { ...tokens, jewel: { ...tokens.jewel, gloss: { ...tokens.jewel.gloss, strength: 0 }, specular: { ...tokens.jewel.specular, strength: 0 } } }
    const plain = computeKeyVisual(k, plainTokens).body
    if (body.kind !== 'jewel' || plain.kind !== 'jewel' || !body.stone.gloss || !body.stone.specular) throw new Error()
    expect(body.stone.lightDirection.x).toBeCloseTo(-Math.SQRT1_2)
    expect(body.stone.lightDirection.y).toBeCloseTo(-Math.SQRT1_2)
    expect(body.stone.gloss.center.x).toBeLessThan(body.stone.center.x)
    expect(body.stone.gloss.center.y).toBeLessThan(body.stone.center.y)
    expect(body.stone.gloss.surface!.radius).toBe(.5)
    expect(body.stone.specular.center.x).toBeLessThan(body.stone.center.x)
    expect(body.stone.specular.center.y).toBeLessThan(body.stone.center.y)
    expect(body.stone.specular.radiusX / body.stone.radiusX).toBeCloseTo(tokens.jewel.specular.majorSize)
    expect(body.stone.specular.radiusY / body.stone.specular.radiusX).toBeCloseTo(tokens.jewel.specular.aspectRatio)
    expect(body.stone.specular.opacity).toBe(tokens.jewel.specular.strength)
    expect(body.stone.gloss.surface!.stops.map(stop => stop.opacity)).toEqual([tokens.jewel.gloss.strength,
      tokens.jewel.gloss.strength * tokens.jewel.gloss.fade.midOpacity, 0])
    expect(body.stone.surface.stops[1].color).toBe(stoneColor)
    expect({ ...body, stone: { ...body.stone, gloss: undefined, specular: undefined } }).toEqual(plain)
    expect(computeKeyVisual(k, tokens).body).toEqual(body)
    expect(k).toEqual(before)
  })
  it('derives JEWEL overlay positions from the shared light direction in Pure rendering', () => {
    const tokens = { ...DEFAULT_RENDER_TOKENS, lighting: { direction: { x: 1, y: 0 } } }
    const body = computeKeyVisual(key('JEWEL'), tokens).body
    if (body.kind !== 'jewel' || !body.stone.gloss || !body.stone.specular) throw new Error()
    expect(body.stone.lightDirection).toEqual({ x: 1, y: 0 })
    expect(body.stone.gloss.center.x).toBeGreaterThan(body.stone.center.x)
    expect(body.stone.gloss.center.y).toBe(body.stone.center.y)
    expect(body.stone.specular.center.x).toBeGreaterThan(body.stone.center.x)
    expect(body.stone.specular.center.y).toBe(body.stone.center.y)
  })
})
describe('Legend', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])('size %s u conversion', size => expect(legendSizeToU(size)).toBe((3 + size) / 27))
  it('resolves override / default / 3 and ignores invalid sizes', () => {
    const l = createEmptyLegend(); expect(resolveLegendSize(l, 'center')).toBe(3)
    l.defaultSize = 5; l.sizes.center = 9; expect(resolveLegendSize(l, 'center')).toBe(9)
    for (const bad of [0, 10, 2.5, NaN, Infinity]) { l.sizes.center = bad; expect(resolveLegendSize(l, 'center')).toBe(5) }
    l.defaultSize = 0; expect(resolveLegendSize(l, 'center')).toBe(3)
  })
  it.each(LEGEND_POSITIONS)('%s anchor and multiline block', position => {
    const k = key(); k.legend = createEmptyLegend(); k.keycapStyle.profileRow = 3; k.legend.text[position] = 'A  B\n\n日本語'
    const visual = computeKeyVisual(k); const l = visual.legends[0]
    const index = LEGEND_POSITIONS.indexOf(position), col = index % 3
    expect(l.textAnchor).toBe(['start', 'middle', 'end'][col])
    expect(l.x).toBeCloseTo((index >= 9 ? [.165, .5, .835] : [.175, .5, .825])[col])
    const expectedFontSize = index < 9 ? 6 / 27 : (.1 - 2 * DEFAULT_RENDER_TOKENS.legend.frontPadding) / 3
    expect(l.fontSize).toBeCloseTo(expectedFontSize)
    expect(l.blockHeight).toBeCloseTo(3 * expectedFontSize)
    expect(l.lines.map(line => line.text)).toEqual(['A  B', '', '日本語'])
    if (index < 3) expect(l.blockTop).toBeCloseTo(.175)
    else if (index < 6) expect(l.blockTop + l.blockHeight / 2).toBeCloseTo(.5)
    else if (index < 9) expect(l.blockTop + l.blockHeight).toBeCloseTo(.825)
    else expect(l.blockTop + l.blockHeight / 2).toBeCloseTo((.875 + .975) / 2)
    expect(l.lines[1].centerY - l.lines[0].centerY).toBeCloseTo(l.fontSize)
  })
  it.each(['DCS', 'FLAT', 'CHICKLET', 'JEWEL'] as const)('%s displays all 12 in fixed order', p => {
    const k = key(p)
    for (const pos of [...LEGEND_POSITIONS].reverse()) k.legend.text[pos] = pos
    expect(computeKeyVisual(k).legends.map(l => l.position)).toEqual(LEGEND_POSITIONS)
  })
  it('does not scale fonts, use Secondary, interpret HTML, wrap or split other whitespace', () => {
    const k = key(); k.legend.text.center = 'A\rB\tC  D\nE\n'; k.legend.kleHtml = { center: '<b>IGNORE</b>' }
    const before = computeKeyVisual(k).legends
    k.shape.secondary = { offsetX: -3, offsetY: -2, width: 2, height: 2 }
    expect(computeKeyVisual(k).legends).toEqual(before)
    k.shape.primary.width = 6.25
    expect(computeKeyVisual(k).legends[0].fontSize).toBe(before[0].fontSize)
    expect(before[0].lines.map(l => l.text)).toEqual(['A\rB\tC  D', 'E', ''])
  })
  it('pure function works from plain bounds without any DOM', () => {
    const l = createEmptyLegend(); l.text.center = 'test'
    expect(computeLegendLayout(l, { minX: .125, minY: .125, maxX: .875, maxY: .875 },
      { minX: .025, minY: .025, maxX: .975, maxY: .975 })[0].x).toBe(.5)
  })
  it.each([['front-center', 'A'], ['front-right', 'A\nB\nC']] as const)('%s clamps the full block into the Front Band', (position, text) => {
    const legend = createEmptyLegend()
    legend.text[position] = text
    legend.sizes[position] = 9
    const before = structuredClone(legend)
    const layout = computeLegendLayout(freeze(legend), { minX: .125, minY: .125, maxX: .875, maxY: .875 },
      { minX: .025, minY: .025, maxX: .975, maxY: .975 })[0]
    expect(layout.fontSize).toBeLessThan(legendSizeToU(9))
    expect(layout.blockTop).toBeGreaterThanOrEqual(.875 + DEFAULT_RENDER_TOKENS.legend.frontPadding)
    expect(layout.blockTop + layout.blockHeight).toBeLessThanOrEqual(.975 - DEFAULT_RENDER_TOKENS.legend.frontPadding)
    expect(legend).toEqual(before)
  })
  it('does not enlarge a small requested Front size and leaves non-Front sizing unchanged', () => {
    const l = createEmptyLegend()
    l.text['front-center'] = 'front'; l.sizes['front-center'] = 1
    l.text.center = 'top'; l.sizes.center = 9
    const tokens = { ...DEFAULT_RENDER_TOKENS, legend: { ...DEFAULT_RENDER_TOKENS.legend, frontPadding: 0 } }
    const layouts = computeLegendLayout(l, { minX: .1, minY: .1, maxX: .9, maxY: .5 },
      { minX: .025, minY: .025, maxX: .975, maxY: .975 }, tokens)
    expect(layouts.find(v => v.position === 'front-center')!.fontSize).toBe(legendSizeToU(1))
    expect(layouts.find(v => v.position === 'center')!.fontSize).toBe(legendSizeToU(9))
  })
})
describe('layout determinism and ownership', () => {
  it('same input yields same model without modifying frozen inputs or tokens', () => {
    const layout = createDefaultLayout({ name: 'test' }); layout.keys = [key(), key('JEWEL')]
    layout.keys[1] = { ...layout.keys[1], id: 'j' }; layout.keys[0].legend.text.center = 'A\nB'
    const before = structuredClone(layout)
    const tokens = freeze(structuredClone(DEFAULT_RENDER_TOKENS))
    const a = computeLayoutVisual(freeze(layout), { tokens })
    expect(a).toEqual(computeLayoutVisual(layout, { tokens }))
    expect(layout).toEqual(before)
    a.keys[0].position.x = 999
    expect(layout.keys[0].position.x).toBe(0)
    expect(computeLayoutVisual(layout, { showBackground: false }).showBackground).toBe(false)
  })
  it('ignores editor settings and compatibility metadata for artwork', () => {
    const layout = createDefaultLayout({ name: 'test' }); layout.keys = [key()]
    const before = computeLayoutVisual(layout)
    layout.editor.showGrid = false; layout.editor.gridSpacing.x = .9
    layout.keys[0].kleRoundTrip = { originalPosition: { x: 999, y: 999 } }
    expect(computeLayoutVisual(layout)).toEqual(before)
  })
})
