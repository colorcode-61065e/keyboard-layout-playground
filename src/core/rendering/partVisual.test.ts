import { describe, expect, it } from 'vitest'
import { createDefaultEncoder, createDefaultKey, createDefaultLayout } from '../model/defaults'
import type { KeyboardLayout, LayoutPart } from '../model/layout'
import { mmToU, uToMm } from '../units/measurement'
import * as caseVisual from './caseVisual'
import * as deskScene from './deskScene'
import { createInitialImageExportSettings, INITIAL_IMAGE_CASE, INITIAL_IMAGE_DESK, prepareImageExport } from './imageExport'
import type { ImageExportSettings } from './imageExport'
import { computePartVisual } from './partVisual'

const FONT = { fontFamily: 'sans-serif', fontWeight: 400, fontStyle: 'normal', ascentEm: .905, descentEm: .212 } as const
const knob = (x: number, y: number, diameter = mmToU(15), more: Partial<LayoutPart> = {}): LayoutPart =>
  ({ ...createDefaultEncoder({ id: `encoder-${x}`, position: { x, y } }), circle: { diameter }, ...more })
const layoutOf = (parts: LayoutPart[], keys = 1): KeyboardLayout => ({ ...createDefaultLayout({ name: '' }), parts,
  keys: Array.from({ length: keys }, (_, x) => createDefaultKey({ id: `key-${x}`, position: { x, y: 0 }, primary: { width: 1, height: 1 } })) })
const prepare = (layout: KeyboardLayout, more: Partial<ImageExportSettings> = {}) => {
  const prepared = prepareImageExport(layout, { ...createInitialImageExportSettings(layout), ...more }, FONT, { caseVisual, deskScene })
  if (!('visual' in prepared)) throw new Error(JSON.stringify(prepared.issues))
  return prepared
}
const inside = (x: number, y: number, bounds: { minX: number; minY: number; maxX: number; maxY: number }) =>
  x >= bounds.minX - 1e-9 && x <= bounds.maxX + 1e-9 && y >= bounds.minY - 1e-9 && y <= bounds.maxY + 1e-9
const shown = { ...INITIAL_IMAGE_CASE, show: true }

describe('the drawing of a knob', () => {
  it('is round its center, which turns with the footprint', () => {
    const visual = computePartVisual(knob(2, 1, mmToU(15), { rotation: 90 }), 'drawn', '#FFFFFF')
    expect(visual.center.x).toBeCloseTo(1.5, 12)
    expect(visual.center.y).toBeCloseTo(1.5, 12)
    expect(uToMm(visual.radius * 2)).toBeCloseTo(15, 12)
  })
  it('as an outline can be seen on a light and on a dark background', () => {
    const color = (backdrop: string) => { const { look } = computePartVisual(knob(0, 0), 'outline', backdrop); return look.kind === 'outline' && look.color }
    expect([color('#FFFFFF'), color('#111111')]).toEqual(['#000000', '#FFFFFF'])
  })
})

describe('images with knobs', () => {
  it('reach as far as a knob outside the keys, its overhang included', () => {
    const { knownBounds } = prepare(layoutOf([knob(4, 3, 2)]))
    expect(inside(0, 0, knownBounds) && inside(5.5, 4.5, knownBounds)).toBe(true)
    expect(prepare(layoutOf([])).knownBounds.maxX).toBeLessThan(2)
  })
  it('can be of knobs alone, with and without a case and a desk', () => {
    const layout = layoutOf([knob(0, 0), knob(2, 0)], 0)
    expect(prepare(layout).visual.parts).toHaveLength(2)
    const desk = prepare(layout, { case: shown, desk: { ...INITIAL_IMAGE_DESK, show: true } }).desk!
    expect(inside(2.5, .5, desk.keyboard)).toBe(true)
    expect([desk.partShape.match(/Z/g)?.length, desk.loosePartShape]).toEqual([2, ''])
    expect(prepare(layout, { desk: { ...INITIAL_IMAGE_DESK, show: true } }).desk!.loosePartShape.match(/Z/g)).toHaveLength(2)
  })
  it('are refused only where there is nothing at all', () => {
    const layout = layoutOf([], 0)
    expect(prepareImageExport(layout, createInitialImageExportSettings(layout), FONT, { caseVisual, deskScene }).issues.map(issue => issue.code)).toContain('image.empty')
  })
})

describe('the case around knobs', () => {
  const cases = (layout: KeyboardLayout, selection: caseVisual.CaseSelection = { range: 'auto', tagIds: [] }) => caseVisual.caseShapes(layout, selection)
  const maxX = (shapes: ReturnType<typeof cases>[number]) => Math.max(...shapes.flat().map(point => point.x))
  it('takes in the whole frame of a knob near the keys', () => {
    expect(cases(layoutOf([knob(1, 0)]))).toHaveLength(1)
    expect(maxX(cases(layoutOf([knob(1, 0)]))[0])).toBeCloseTo(2, 9)
    expect(maxX(cases(layoutOf([knob(1, 0, 2)]))[0])).toBeCloseTo(2.5, 9)
  })
  it('is one of its own for a knob more than 1.25u away', () => {
    expect(cases(layoutOf([knob(2.25, 0)]))).toHaveLength(1)
    expect(cases(layoutOf([knob(2.3, 0)]))).toHaveLength(2)
  })
  it('by tag takes the knobs with the tag', () => {
    const layout = layoutOf([knob(1, 0, undefined, { tagIds: ['t'] }), knob(5, 0)])
    layout.tags = [{ id: 't', name: 't', color: '#FFFFFF' }]
    const [shape, ...rest] = cases(layout, { range: 'tags', tagIds: ['t'] })
    expect(rest).toEqual([])
    expect(maxX(shape)).toBeCloseTo(2, 9)
  })
})
