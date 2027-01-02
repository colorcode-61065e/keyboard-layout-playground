import { describe, expect, it } from 'vitest'
import { convexGap } from '../geometry/convexGap'
import { keyWorldVertices } from '../geometry/selection'
import { createDefaultKey, createDefaultLayout } from '../model/defaults'
import type { Key, KeyboardLayout } from '../model/layout'
import { templateLayout as template, TEMPLATES_AT_PITCHES } from '../../features/layout-editor/templates/templateFixture'
import { automaticCaseColor, CASE_COLOR_TOKENS, mostCommonKeyColor } from './caseColor'
import { CASE_TOKENS, caseShapes, computeCaseVisuals, groupNearKeys } from './caseVisual'
import type { CaseSelection } from './caseVisual'
import { contrastRatio } from './color'
import { computePngRasterBounds, createInitialImageExportSettings, imageSettingsIdentity, prepareImageExport } from './imageExport'
import type { ImageExportSettings } from './imageExport'
import { computeLayoutVisual } from './layoutVisual'
import { computeRoundedOutlines, outlineContains } from './roundedOutline'

const AUTO: CaseSelection = { range: 'auto', tagIds: [] }
const FONT = { fontFamily: 'sans-serif', fontWeight: 400, fontStyle: 'normal', ascentEm: .905, descentEm: .212 } as const
let count = 0
const key = (x: number, y: number, { width = 1, height = 1, rotation = 0, tagIds = [], color }: {
  width?: number; height?: number; rotation?: number; tagIds?: string[]; color?: string } = {}): Key => {
  const made = createDefaultKey({ id: `key-${++count}`, position: { x, y }, primary: { width, height } })
  if (color && made.keycapStyle.profile !== 'JEWEL') made.keycapStyle.color = color
  return { ...made, rotation, tagIds }
}
const layoutOf = (keys: Key[], tags: string[] = []): KeyboardLayout => ({ ...createDefaultLayout({ name: '' }), keys,
  tags: tags.map(id => ({ id, name: id, color: '#FFFFFF' })) })
const outlines = (layout: KeyboardLayout, selection = AUTO) => caseShapes(layout, selection)
  .map(shapes => computeRoundedOutlines(shapes, CASE_TOKENS.reach, [CASE_TOKENS.bezel])[0])

describe('which keys share a case', () => {
  it('takes every template for one keyboard, and one with its halves apart for two', () => {
    expect(TEMPLATES_AT_PITCHES).toHaveLength(48)
    for (const { id, pitch, createLayout } of TEMPLATES_AT_PITCHES) {
      expect([id, pitch, groupNearKeys(createLayout().keys).length]).toEqual([id, pitch, id === 'split-65' || id === 'cornix-lp' ? 2 : 1])
    }
    expect(groupNearKeys([key(0, 0)])).toEqual([[0]])
  })
  it.each(['1u', '17mm', '16mm'] as const)('tells the near halves of Jiffy75 LP at %s apart by their tags', pitch => {
    const layout = template('jiffy75-lp', pitch), tagIds = layout.tags.map(tag => tag.id)
    const [left, right, ...others] = computeCaseVisuals(layout, { range: 'tags', tagIds }, '#888888')
    expect(others).toEqual([])
    expect(left.bounds.minX).toBeLessThan(right.bounds.minX)
    expect(left.bounds.maxX).toBeLessThan(right.bounds.maxX)
    // Each is the outline of its own keys, not one hull around keys that are apart.
    for (const tagId of tagIds) expect(groupNearKeys(layout.keys.filter(key => key.tagIds.includes(tagId)))).toHaveLength(1)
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
  it.each([['ansi-full', '1u'], ['ansi-75', '1u'], ['ansi-tkl', '1u'], ['iso-jp-full', '1u'], ['split-65', '17mm'], ['ansi-tkl', '17mm'], ['iso-jp-full', '16mm']] as const)('has no hole and goes around every key of %s at %s', (id, pitch) => {
    const layout = template(id, pitch), cases = outlines(layout)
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
  it.each(['ansi-full', 'iso-jp-full', 'ansi-75', 'ansi-65'])('is a rectangle for %s', id => {
    const [outline] = outlines(template(id)), keys = template(id).keys.flatMap(keyWorldVertices)
    expect(outline.loops[0]).toHaveLength(8)
    expect(outline.bounds.maxX - outline.bounds.minX).toBeCloseTo(Math.max(...keys.map(p => p.x)) - Math.min(...keys.map(p => p.x)) + .6, 9)
    expect(outline.bounds.maxY - outline.bounds.minY).toBeCloseTo(Math.max(...keys.map(p => p.y)) - Math.min(...keys.map(p => p.y)) + .6, 9)
  })
  it('has straight tops for a split keyboard, and keeps the deep corner beside the thumb keys', () => {
    const cases = outlines(template('split-65'))
    expect(cases).toHaveLength(2)
    for (const { bounds, loops } of cases) {
      const corner = (x: number, y: number) => outlineContains({ loops } as never, { x, y })
      // Two rounded corners at the top, two at the bottom, and the step with one rounded each way.
      expect(corner(bounds.minX + .4, bounds.minY + .05) && corner(bounds.maxX - .4, bounds.minY + .05)).toBe(true)
      expect([corner(bounds.minX + .4, bounds.maxY - .4), corner(bounds.maxX - .4, bounds.maxY - .4)].sort()).toEqual([false, true])
    }
  })
  describe.each([0, 17, -30, 90])('with a dent, turned by %i degrees', rotation => {
    const angle = rotation * Math.PI / 180
    const at = (x: number, y: number) => ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) })
    /** Rectangles as x, y, width and height, turned together about the origin. */
    const board = (...rectangles: [number, number, number, number][]) => outlines(layoutOf(rectangles.map(([x, y, width, height]) => {
      // A key turns about its position, the top left corner.
      const corner = at(x, y)
      return key(corner.x, corner.y, { width, height, rotation })
    })))[0]
    const inside = (outline: ReturnType<typeof board>, x: number, y: number) => outlineContains(outline, at(x, y))
    it.each([.25, .5, 1, 1.005])('fills one that is %d u deep, narrow or wide', depth => {
      for (const width of [1.5, 3, 8]) {
        const middle = board([0, 0, 2, 3], [2, depth, width, 3 - depth], [2 + width, 0, 2, 3])
        const end = board([0, 0, 2, 3], [2, depth, width, 3 - depth])
        expect(middle.loops[0]).toHaveLength(8)
        expect(end.loops[0]).toHaveLength(8)
        expect(inside(middle, 2 + width / 2, -.29)).toBe(true)
        expect(inside(end, 1.9 + width, -.29)).toBe(true)
      }
    })
    it('keeps one that is deeper', () => {
      const middle = board([0, 0, 2, 3], [2, 1.1, 5, 1.9], [7, 0, 2, 3]), end = board([0, 0, 2, 3], [2, 1.1, 5, 1.9])
      expect(inside(middle, 4.5, .2)).toBe(false)
      expect(inside(end, 6.5, .2)).toBe(false)
    })
    it('does not fill a part of a deeper one', () => {
      // The last key lies .75 u behind the second, which is hidden from it by the first: 1.25 u behind that.
      const outline = board([.5, 0, 2, 1], [0, 1, 2.5, 1], [1.25, 2, 1.25, 2])
      expect(inside(outline, .3, 3.5)).toBe(false)
      expect(inside(outline, 0, .1)).toBe(true)
    })
    it('looks past a slot as narrow as the gaps of one keyboard', () => {
      const outline = board([0, 0, 3, 5], [4, 0, 3, 5], [8, 1, 4, 4])
      expect(outline.loops[0]).toHaveLength(8)
    })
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
      expect(contrastRatio(automaticCaseColor(keys, background), background)).toBeGreaterThanOrEqual(CASE_COLOR_TOKENS.minimumContrast)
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
    const plain = prepareImageExport(layout, initial, FONT), framed = prepareImageExport(layout, { ...initial, case: frame }, FONT, { caseVisual: { computeCaseVisuals } })
    if (!('visual' in plain) || !('visual' in framed)) throw new Error('not prepared')
    expect(plain.visual).not.toHaveProperty('cases')
    expect(plain.knownBounds).toBe(plain.formalBounds)
    expect(framed.knownBounds).toEqual({ minX: -.3, minY: -.3, maxX: 1.3, maxY: 1.3 })
    const wide = computePngRasterBounds(framed.knownBounds, .5, 72, '16:9')!
    expect(wide.width / wide.height).toBe(16 / 9)
    expect(wide.viewBox.minY).toBeLessThanOrEqual(-.8 + 1e-4)
  })
})
