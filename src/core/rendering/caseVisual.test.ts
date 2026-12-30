import { describe, expect, it } from 'vitest'
import { convexGap } from '../geometry/convexGap'
import { keyWorldVertices } from '../geometry/selection'
import { createDefaultKey, createDefaultLayout } from '../model/defaults'
import type { Key, KeyboardLayout } from '../model/layout'
import { LAYOUT_TEMPLATES } from '../../features/layout-editor/templates/layoutTemplates'
import { automaticCaseColor, CASE_TOKENS, caseShapes, computeCaseVisuals, groupNearKeys, mostCommonKeyColor } from './caseVisual'
import type { CaseSelection } from './caseVisual'
import { contrastRatio } from './color'
import { computePngRasterBounds, createInitialImageExportSettings, imageSettingsIdentity, prepareImageExport } from './imageExport'
import type { ImageExportSettings } from './imageExport'
import { computeLayoutVisual } from './layoutVisual'
import { computeRoundedOutlines, outlineContains } from './roundedOutline'

const AUTO: CaseSelection = { range: 'auto', tagIds: [] }
const FONT = { fontFamily: 'sans-serif', fontWeight: 400, fontStyle: 'normal' } as const
let count = 0
const key = (x: number, y: number, { width = 1, height = 1, rotation = 0, tagIds = [], color }: {
  width?: number; height?: number; rotation?: number; tagIds?: string[]; color?: string } = {}): Key => {
  const made = createDefaultKey({ id: `key-${++count}`, position: { x, y }, primary: { width, height } })
  if (color && made.keycapStyle.profile !== 'JEWEL') made.keycapStyle.color = color
  return { ...made, rotation, tagIds }
}
const layoutOf = (keys: Key[], tags: string[] = []): KeyboardLayout => ({ ...createDefaultLayout({ name: '' }), keys,
  tags: tags.map(id => ({ id, name: id, color: '#FFFFFF' })) })
const template = (id: string) => LAYOUT_TEMPLATES.find(item => item.id === id)!.createLayout()
const outlines = (layout: KeyboardLayout, selection = AUTO) => caseShapes(layout, selection)
  .map(shapes => computeRoundedOutlines(shapes, CASE_TOKENS.reach, [CASE_TOKENS.bezel])[0])

describe('which keys share a case', () => {
  it('takes every template for one keyboard, and a split one for two', () => {
    const counts = Object.fromEntries(LAYOUT_TEMPLATES.map(item => [item.id, groupNearKeys(item.createLayout().keys).length]))
    expect(counts).toEqual({ 'ansi-60': 1, 'ansi-65': 1, 'ansi-75': 1, 'ansi-tkl': 1, 'ansi-full': 1, 'iso-jp-full': 1,
      'split-65-1u': 2, 'ortho-65-1u': 1, 'split-65-16mm': 2, 'ortho-65-16mm': 1, 'split-65-17mm': 2, 'ortho-65-17mm': 1 })
    expect(groupNearKeys([key(0, 0)])).toEqual([[0]])
  })
  it.each([0, 30])('parts keys above the limit and not at it, turned by %i degrees', rotation => {
    const angle = rotation * Math.PI / 180
    for (const [gap, groups] of [[1.2, 1], [1.25, 1], [1.26, 2]]) {
      const second = key((1 + gap) * Math.cos(angle), (1 + gap) * Math.sin(angle), { rotation })
      expect(groupNearKeys([key(0, 0, { rotation }), second])).toHaveLength(groups)
    }
  })
  it('measures between the real shapes, not the boxes around them', () => {
    // The box of a square turned by 45 degrees comes closer to the corner of the other key than the square does.
    const turned = key(3, 0, { rotation: 45 }), other = key(.4, 1.9)
    const gap = convexGap(keyWorldVertices(turned), keyWorldVertices(other))
    expect(gap).toBeGreaterThan(1.25)
    expect(groupNearKeys([turned, other])).toHaveLength(2)
  })
  it('draws one case for each chosen tag, and none for keys without one', () => {
    const layout = layoutOf([key(0, 0, { tagIds: ['a'] }), key(1, 0, { tagIds: ['a', 'b'] }), key(2, 0, { tagIds: ['b'] }), key(3, 0)], ['a', 'b', 'empty'])
    const boxes = (tagIds: string[]) => computeCaseVisuals(layout, { range: 'tags', tagIds }, '#888888').map(item => item.bounds)
    const a = { minX: -.3, minY: -.3, maxX: 2.3, maxY: 1.3 }, b = { ...a, minX: .7, maxX: 3.3 }
    expect(boxes(['b', 'a'])).toEqual([a, b])
    expect(boxes(['b'])).toEqual([b])
    expect(boxes([])).toEqual([])
    expect(boxes(['empty', 'gone'])).toEqual([])
  })
  it('puts the keys of one tag into one case even when they are far apart', () => {
    const layout = layoutOf([key(0, 0, { tagIds: ['a'] }), key(8, 3, { tagIds: ['a'] })], ['a'])
    const [only, ...others] = outlines(layout, { range: 'tags', tagIds: ['a'] })
    expect(others).toEqual([])
    expect(only.loops).toHaveLength(1)
    expect(outlineContains(only, { x: 4.5, y: 2 })).toBe(true)
  })
})

describe('the shape of a case', () => {
  it.each(['ansi-full', 'ansi-75', 'ansi-tkl', 'iso-jp-full', 'split-65-17mm'])('has no hole and goes around every key of %s', id => {
    const layout = template(id), cases = outlines(layout)
    for (const { loops } of cases) expect(loops).toHaveLength(1)
    for (const item of layout.keys) expect(cases.some(outline => keyWorldVertices(item).every(p => outlineContains(outline, p)))).toBe(true)
  })
  it('runs straight past the gaps between keys that face each other', () => {
    const [outline] = outlines(template('ansi-tkl'))
    // A tenkeyless keyboard is a rectangle, though it has gaps in the function row and beside the up arrow.
    expect(outline.loops[0]).toHaveLength(8)
    expect(outline.bounds).toEqual({ minX: -.3, minY: -.3, maxX: 19.3, maxY: 6.3 })
  })
  it('keeps turned keys and keys of two rectangles inside', () => {
    const iso = createDefaultKey({ id: 'iso', position: { x: 5, y: 0 }, primary: { width: 1.25, height: 2 }, secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 } })
    const keys = [iso, key(3.6, 0, { rotation: 12 }), key(2.5, 0, { rotation: -20 }), { ...iso, id: 'turned', position: { x: 7, y: 1 }, rotation: 15 }]
    const [outline, ...others] = outlines(layoutOf(keys))
    expect(others).toEqual([])
    for (const p of keys.flatMap(keyWorldVertices)) {
      expect(outlineContains(outline, p)).toBe(true)
      for (let turn = 0; turn < 12; turn++) expect(outlineContains(outline, { x: p.x + .299 * Math.cos(turn * Math.PI / 6), y: p.y + .299 * Math.sin(turn * Math.PI / 6) })).toBe(true)
    }
  })
  it('gives the same paths every time, also for 400 keys', () => {
    const layout = layoutOf(Array.from({ length: 400 }, (_, index) => key((index % 25) * 1.25, Math.floor(index / 25) * 1.5)))
    const first = computeCaseVisuals(layout, AUTO, '#888888')
    expect(first).toHaveLength(1)
    expect(computeCaseVisuals(layout, AUTO, '#888888')).toEqual(first)
  })
})

describe('the colour of a case', () => {
  const colorOf = (layout: KeyboardLayout, showGroups = false) => mostCommonKeyColor(computeLayoutVisual(layout, { showGroups, groupOpacity: 1 }).keys)
  it('comes from the most common colour drawn, the first of two equally common ones', () => {
    const [red, blue] = ['#AA0000', '#0000AA']
    expect(colorOf(layoutOf([key(0, 0, { color: red }), key(1, 0, { color: blue }), key(2, 0, { color: blue })]))).toBe(blue)
    expect(colorOf(layoutOf([key(0, 0, { color: red }), key(1, 0, { color: blue })]))).toBe(red)
  })
  it('counts a JEWEL key with its base, and grouped keys with the colour of the shown group', () => {
    const jewel = key(0, 0)
    jewel.keycapStyle = { profile: 'JEWEL', baseColor: '#123456', stoneColor: '#FF0000' }
    expect(colorOf(layoutOf([jewel]))).toBe('#123456')
    const layout = layoutOf([key(0, 0, { color: '#AA0000' })])
    layout.groups = [{ id: 'g', name: '', color: '#00AA00' }]
    layout.keys[0].groupId = 'g'
    expect([colorOf(layout), colorOf(layout, true)]).toEqual(['#AA0000', '#00AA00'])
  })
  it('stands out from the background', () => {
    for (const color of ['#F5F3ED', '#FFFFFF', '#000000', '#303034', '#808080', '#8A63A8']) for (const background of ['#E8E8E8', '#FFFFFF', '#000000', '#222226', '#808080', '#C9C7C2']) {
      const { keys } = computeLayoutVisual(layoutOf([key(0, 0, { color })]))
      expect(contrastRatio(automaticCaseColor(keys, background), background)).toBeGreaterThanOrEqual(CASE_TOKENS.minimumContrast)
    }
  })
})

describe('the case in the image settings', () => {
  const layout = layoutOf([key(0, 0, { tagIds: ['a'] })], ['a', 'b'])
  const initial = createInitialImageExportSettings(layout)
  const frame = { show: true, range: 'auto', tagIds: [] } as const
  const identity = (settings: Partial<ImageExportSettings>) => imageSettingsIdentity({ ...initial, ...settings })
  it('changes the identity with everything that is drawn, and with nothing else', () => {
    expect(identity({})).toBe('0.5|document|1|1|0.25|0|0')
    expect(identity({ case: { ...frame, show: false, color: '#FF0000' } })).toBe(identity({}))
    const tags = { ...frame, range: 'tags' } as const
    const drawn = [{}, { case: frame }, { case: { ...frame, color: '#FF0000' } }, { case: { ...tags, tagIds: ['a'] } },
      { case: { ...tags, tagIds: ['a', 'b'] } }, { case: { ...tags, tagIds: ['a'], color: '#FF0000' } }].map(identity)
    expect(new Set(drawn).size).toBe(drawn.length)
    expect(identity({ case: { ...tags, tagIds: ['b', 'a'] } })).toBe(drawn[4])
    expect(identity({ case: tags })).toBe(identity({}))
  })
  it('is known before anything is measured, so that the size check counts it', () => {
    const plain = prepareImageExport(layout, initial, FONT), framed = prepareImageExport(layout, { ...initial, case: frame }, FONT)
    if (!('visual' in plain) || !('visual' in framed)) throw new Error('not prepared')
    expect(plain.visual).not.toHaveProperty('cases')
    expect(plain.knownBounds).toBe(plain.formalBounds)
    expect(framed.knownBounds).toEqual({ minX: -.3, minY: -.3, maxX: 1.3, maxY: 1.3 })
    const wide = computePngRasterBounds(framed.knownBounds, .5, 72, '16:9')!
    expect(wide.width / wide.height).toBe(16 / 9)
    expect(wide.viewBox.minY).toBeLessThanOrEqual(-.8 + 1e-4)
  })
})
