import { describe, expect, it } from 'vitest'
import { createDefaultBoard, createDefaultEncoder, createDefaultKey, createDefaultLayout, createDefaultTrackball } from '../model/defaults'
import type { Encoder, KeyboardLayout, LayoutPart } from '../model/layout'
import { mmToU, uToMm } from '../units/measurement'
import * as caseVisual from './caseVisual'
import * as deskScene from './deskScene'
import { mixColor } from './color'
import { createInitialImageExportSettings, INITIAL_IMAGE_CASE, INITIAL_IMAGE_DESK, prepareImageExport } from './imageExport'
import type { ImageExportSettings } from './imageExport'
import { computePartVisuals } from './partVisual'
import type { RoundPartVisual } from './types'

const FONT = { fontFamily: 'sans-serif', fontWeight: 400, fontStyle: 'normal', ascentEm: .905, descentEm: .212 } as const
const knob = (x: number, y: number, diameter = mmToU(15), more: Partial<Encoder> = {}): Encoder =>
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

const computePartVisual = (...args: Parameters<typeof computePartVisuals>) => computePartVisuals(...args)[0] as RoundPartVisual

it('the base has the color it is given and an edge of that color darkened; an outline has neither', () => {
  const ball = { ...createDefaultTrackball({ id: 't', position: { x: 0, y: 0 } }), baseColor: '#C86432' }
  const look = (part: typeof ball, style: 'drawn' | 'outline') => { const [plate] = computePartVisuals(part, style, '#FFFFFF'); return plate.shape === 'plate' ? plate.look : undefined }
  expect(look(ball, 'drawn')).toMatchObject({ fill: '#C86432', edgeColor: mixColor('#C86432', '#000000', .35) })
  expect(look({ ...ball, baseColor: 'no color' }, 'drawn')).toMatchObject({ fill: '#A7ABB2' })
  expect(look(ball, 'outline')).toEqual(look({ ...ball, baseColor: '#A7ABB2' }, 'outline'))
})

describe('images with trackballs and boards', () => {
  const at = { x: 3, y: 0 }
  const ball = createDefaultTrackball({ id: 't', position: at }), board = createDefaultBoard({ id: 'b', position: at })
  it('draw the trackball always, and the board only when asked', () => {
    const layout = layoutOf([ball, board]), kinds = (more: Partial<ImageExportSettings>) => prepare(layout, more).visual.parts.map(part => [part.kind, part.shape])
    const trackball = [['trackball', 'plate'], ['trackball', 'round']]
    expect(kinds({})).toEqual(trackball)
    expect(kinds({ showBoards: false })).toEqual(trackball)
    expect(kinds({ showBoards: true })).toEqual([...trackball, ['board', 'plate']])
  })
  it('have a case around the board also when it is not drawn', () => {
    const layout = layoutOf([board]), reach = (showBoards: boolean) => prepare(layout, { case: shown, showBoards }).knownBounds
    expect(reach(false)).toEqual(reach(true))
    expect(reach(false).maxY).toBeGreaterThan(mmToU(33))
    expect(prepare(layout).knownBounds.maxY).toBeLessThan(mmToU(33))
  })
  it('need something besides a board that is not drawn', () => {
    const layout = layoutOf([board], 0), codes = (showBoards: boolean) =>
      prepareImageExport(layout, { ...createInitialImageExportSettings(layout), showBoards }, FONT, { caseVisual, deskScene }).issues.map(issue => issue.code)
    expect(codes(false)).toContain('image.empty')
    expect(codes(true)).not.toContain('image.empty')
  })
  it('have a shadow on the desk under the ball, and under what is drawn of the plates', () => {
    const scene = (showBoards: boolean) => prepare(layoutOf([ball, board]), { case: shown, showBoards, desk: { ...INITIAL_IMAGE_DESK, show: true } }).desk!
    const count = (path: string) => path.match(/Z/g)?.length ?? 0
    expect([count(scene(false).partShape), count(scene(false).plateShape), count(scene(true).plateShape)]).toEqual([1, 1, 2])
  })
  it('have the name of a board on one line, and none without a name', () => {
    const label = (text?: string) => { const [plate] = computePartVisuals({ ...board, label: text }, 'drawn', '#FFFFFF'); return plate.shape === 'plate' ? plate.label?.text : undefined }
    expect([label('My\n board'), label('  '), label(undefined)]).toEqual(['My board', undefined, undefined])
  })
})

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
