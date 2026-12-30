import { describe, expect, it } from 'vitest'
import type { Bounds } from '../geometry/rect'
import { createDefaultKey, createDefaultLayout } from '../model/defaults'
import type { KeyboardLayout } from '../model/layout'
import { LAYOUT_TEMPLATES } from '../../features/layout-editor/templates/layoutTemplates'
import * as caseVisual from './caseVisual'
import { contrastRatio } from './color'
import * as deskScene from './deskScene'
import { computeWoodGrain, DESK_SHADOWS, deskMatSize, placeDeskName, shadowLayers } from './deskScene'
import { computeDeskPngBounds, createInitialImageExportSettings, DESK_ASPECT_RATIOS, DESK_MATS, DESK_PNG_WIDTHS, finalizeImageBounds, imageSettingsIdentity,
  INITIAL_IMAGE_CASE, INITIAL_IMAGE_DESK, pngDimensionsWithinProductLimit, preliminaryPngBounds, prepareImageExport, SVG_PIXELS_PER_U } from './imageExport'
import type { ImageDeskSettings, ImageExportSettings } from './imageExport'

const FONT = { fontFamily: 'sans-serif', fontWeight: 400, fontStyle: 'normal' } as const
const template = (id: string) => LAYOUT_TEMPLATES.find(item => item.id === id)!.createLayout()
const prepare = (layout: KeyboardLayout, desk: Partial<ImageDeskSettings> = {}, more: Partial<ImageExportSettings> = {}) => {
  const prepared = prepareImageExport(layout, { ...createInitialImageExportSettings(layout), case: { ...INITIAL_IMAGE_CASE, show: true },
    desk: { ...INITIAL_IMAGE_DESK, show: true, ...desk }, ...more }, FONT, { caseVisual, deskScene })
  if (!('visual' in prepared) || !prepared.desk) throw new Error('not prepared')
  return { prepared, scene: prepared.desk }
}
const noCase = { case: INITIAL_IMAGE_CASE }
const middle = (b: Bounds) => ({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 })
const width = (b: Bounds) => b.maxX - b.minX
const height = (b: Bounds) => b.maxY - b.minY
const apart = (a: Bounds, b: Bounds) => a.maxX <= b.minX || b.maxX <= a.minX || a.maxY <= b.minY || b.maxY <= a.minY
const inside = (a: Bounds, b: Bounds) => a.minX >= b.minX && a.maxX <= b.maxX && a.minY >= b.minY && a.maxY <= b.maxY
const wide = (keyWidth: number, keyHeight = 1) => ({ ...createDefaultLayout({ name: '' }),
  keys: [createDefaultKey({ id: 'wide', position: { x: 0, y: 0 }, primary: { width: keyWidth, height: keyHeight } })] })

describe('the desk mat', () => {
  it.each([['600x300', 31.496, 15.748], ['800x300', 41.995, 15.748], ['800x400', 41.995, 20.997], ['900x400', 47.244, 20.997]] as const)('is %s mm at the scale of the keys', (mat, w, h) => {
    const size = deskMatSize({ mat })
    expect(size.width).toBeCloseTo(w, 3)
    expect(size.height).toBeCloseTo(h, 3)
    const { scene } = prepare(template('ansi-60'), { mat })
    expect([width(scene.mat), height(scene.mat)]).toEqual([expect.closeTo(size.width, 9), expect.closeTo(size.height, 9)])
  })
  it('is in the middle of the image, with at least 2 u of the desk around it', () => {
    for (const mat of DESK_MATS) for (const aspectRatio of DESK_ASPECT_RATIOS) for (const mouse of [true, false]) {
      const { scene } = prepare(template('ansi-60'), { mat, mouse })
      const { viewBox } = finalizeImageBounds(scene.image, 0, SVG_PIXELS_PER_U, aspectRatio)!
      expect(middle(viewBox).x).toBeCloseTo(middle(scene.mat).x, 3)
      expect(middle(viewBox).y).toBeCloseTo(middle(scene.mat).y, 3)
      for (const room of [scene.mat.minX - viewBox.minX, scene.mat.minY - viewBox.minY, viewBox.maxX - scene.mat.maxX, viewBox.maxY - scene.mat.maxY]) expect(room).toBeGreaterThanOrEqual(2 - 1e-4)
    }
  })
  it.each(['wood', 'white', 'black'] as const)('can be told from the %s desk, whatever its colour', color => {
    for (const background of ['#F1F0EC', '#1F1F22', '#D3B188', '#FFFFFF', '#000000', '#808080', '#E8E8E8']) {
      const layout = template('ansi-60')
      layout.appearance.backgroundColor = background
      const { scene } = prepare(layout, { color })
      const desk = deskScene.DESK_COLORS_HEX[color]
      expect(Math.max(contrastRatio(scene.matEdgeColor, desk), contrastRatio(scene.matColor, desk))).toBeGreaterThanOrEqual(1.3)
    }
  })
})

describe('what lies on the mat', () => {
  it('puts the keyboard in the middle, or the keyboard and the mouse together', () => {
    const alone = prepare(template('ansi-75'), { mouse: false }).scene, both = prepare(template('ansi-75')).scene
    expect(alone.mouse).toBeUndefined()
    expect(middle(alone.keyboard)).toEqual({ x: expect.closeTo(middle(alone.mat).x, 9), y: expect.closeTo(middle(alone.mat).y, 9) })
    const mouse = both.mouse!.bounds
    expect(mouse.minX - both.keyboard.maxX).toBeCloseTo(3, 9)
    expect((both.keyboard.minX + mouse.maxX) / 2).toBeCloseTo(middle(both.mat).x, 9)
    expect(middle(mouse).y).toBeCloseTo(middle(both.keyboard).y, 9)
    expect([width(mouse), height(mouse)]).toEqual([expect.closeTo(60 / 19.05, 9), expect.closeTo(110 / 19.05, 9)])
  })
  it('takes the case for the keyboard, or the keys without one, and both halves of a split one', () => {
    const framed = prepare(template('split-65-1u'), { mouse: false }).scene, bare = prepare(template('split-65-1u'), { mouse: false }, noCase).scene
    expect(width(framed.keyboard)).toBeCloseTo(width(bare.keyboard) + .6, 9)
    expect(middle(framed.mat).x).toBeCloseTo(middle(framed.keyboard).x, 9)
    expect([framed.keyShape, bare.caseShape]).toEqual(['', ''])
    expect(framed.caseShape.match(/M/g)).toHaveLength(2)
    expect(bare.keyShape.match(/M/g)).toHaveLength(template('split-65-1u').keys.length)
  })
  it('gives keys outside the chosen cases a shadow of their own', () => {
    const layout = template('ansi-60')
    layout.tags = [{ id: 'a', name: '', color: '#FFFFFF' }]
    layout.keys[0].tagIds = ['a']
    const { scene } = prepare(layout, {}, { case: { show: true, range: 'tags', tagIds: ['a'] } })
    expect(scene.caseShape.match(/M/g)).toHaveLength(1)
    expect(scene.keyShape.match(/M/g)).toHaveLength(layout.keys.length - 1)
  })
  it('gives the mouse the colour of the keys, or one that shows on the mat', () => {
    const layout = template('ansi-60')
    layout.appearance.backgroundColor = '#303040'
    expect(prepare(layout).scene.mouse!.color).toBe('#F5F3ED')
    layout.appearance.backgroundColor = '#F5F3ED'
    expect(contrastRatio(prepare(layout).scene.mouse!.color, '#F5F3ED')).toBeGreaterThanOrEqual(1.3)
  })
})

describe('a keyboard larger than the mat', () => {
  it.each([[wide(34), true], [wide(3, 18), true], [wide(20), false], [wide(25), true]])('is noticed (%#)', (layout, overflows) => {
    expect(prepare(layout, { mat: '600x300' }).scene.overflows).toBe(overflows)
  })
  it('stays whole in the image, with 2 u of the desk beyond it, and the PNG as large as chosen', () => {
    for (const layout of [wide(60), wide(3, 40)]) for (const aspectRatio of DESK_ASPECT_RATIOS) {
      const { prepared, scene } = prepare(layout, { aspectRatio })
      const image = preliminaryPngBounds(prepared, { width: 1920 })!
      for (const item of [scene.keyboard, scene.mouse!.bounds]) {
        expect(Math.min(item.minX - image.viewBox.minX, image.viewBox.maxX - item.maxX, item.minY - image.viewBox.minY, image.viewBox.maxY - item.maxY)).toBeGreaterThanOrEqual(2 - 1e-4)
      }
      expect(middle(image.viewBox).x).toBeCloseTo(middle(scene.mat).x, 3)
      expect(image.width).toBe(1920)
    }
  })
  it('happens to no template on the first mat', () => {
    for (const item of LAYOUT_TEMPLATES) expect([item.id, prepare(item.createLayout()).scene.overflows]).toEqual([item.id, false])
  })
})

describe('the size of a PNG with a desk', () => {
  const sizes = { '1:1': [1920, 2560, 3840], '4:3': [1440, 1920, 2880], '16:9': [1080, 1440, 2160] } as const
  it('is the chosen width and the height of the ratio, and nothing is stretched', () => {
    const { scene } = prepare(template('ansi-75'))
    for (const aspectRatio of DESK_ASPECT_RATIOS) DESK_PNG_WIDTHS.forEach((pixels, index) => {
      const image = computeDeskPngBounds(scene.image, pixels, aspectRatio)!
      expect([image.width, image.height]).toEqual([pixels, sizes[aspectRatio][index]])
      expect(pngDimensionsWithinProductLimit(image.width, image.height)).toBe(true)
      expect(width(image.viewBox) / height(image.viewBox)).toBeCloseTo(image.width / image.height, 9)
    })
  })
  it('is not given by a resolution, nor is that of a plain image by a width', () => {
    const { prepared } = prepare(template('ansi-60'))
    expect(preliminaryPngBounds(prepared, 150)).toBeUndefined()
    const plain = prepareImageExport(template('ansi-60'), createInitialImageExportSettings(template('ansi-60')), FONT)
    expect('visual' in plain && preliminaryPngBounds(plain, { width: 1920 })).toBeUndefined()
  })
})

describe('the names on the mat', () => {
  const title = { width: 6, height: .41 }, author = { width: 3, height: .26 }
  it.each(['ansi-60', 'ansi-full'])('stay on it and clear of the keyboard %s and the mouse', id => {
    for (const mat of DESK_MATS) for (const mouse of [true, false]) {
      const { scene } = prepare(template(id), { mat, mouse })
      const things = [scene.keyboard, ...(scene.mouse ? [scene.mouse.bounds] : [])]
      for (const [role, size] of [['title', title], ['author', author]] as const) {
        const { bounds, scale } = placeDeskName(role, size, scene.mat, things)
        expect(scale).toBe(1)
        expect(inside(bounds, scene.mat)).toBe(true)
        for (const item of things) expect(apart(bounds, item)).toBe(true)
      }
      expect(placeDeskName('title', title, scene.mat, things).bounds).toMatchObject({ minX: scene.mat.minX + 1, minY: scene.mat.minY + 1 })
    }
  })
  it('move out of the way of a keyboard nearly as high as the mat', () => {
    const { scene } = prepare(wide(26, 13), { mat: '600x300', mouse: false })
    expect(scene.overflows).toBe(false)
    const { bounds } = placeDeskName('title', title, scene.mat, [scene.keyboard])
    expect(bounds.minY).not.toBe(scene.mat.minY + 1)
    expect([inside(bounds, scene.mat), apart(bounds, scene.keyboard)]).toEqual([true, true])
  })
  it('are drawn smaller when they are longer than the mat', () => {
    const mat = { minX: 0, minY: 0, maxX: 30, maxY: 15 }
    const { bounds, scale } = placeDeskName('author', { width: 56, height: .4 }, mat, [])
    expect(scale).toBe(.5)
    expect(bounds).toMatchObject({ minX: 1, maxX: 29, maxY: 14 })
  })
  it('have a colour that reads on the mat, also when the plain image was transparent', () => {
    const layout = template('ansi-60')
    const color = (background: string) => { layout.appearance.backgroundColor = background; return prepare(layout, {}, { background: 'transparent' }).prepared.metadataColor }
    expect([color('#E8E8E8'), color('#202028')]).toEqual(['#333333', '#F2F2F2'])
  })
})

describe('the wood and the shadows', () => {
  it('draws the same wood every time, and the same line at the same place in a larger image', () => {
    const area = { minX: -20, minY: -10, maxX: 20, maxY: 10 }, center = { x: 1, y: 2 }
    const small = computeWoodGrain(area, center), large = computeWoodGrain({ minX: -44, minY: -10, maxX: 44, maxY: 10 }, center)
    expect(computeWoodGrain(area, center)).toEqual(small)
    expect(large.boards).toEqual(small.boards)
    // Every point of the small image is one of the large image, too.
    small.lines.forEach((line, index) => {
      const points = (d: string) => new Set(d.match(/-?[\d.]+ -?[\d.]+(?=[MSC]|$)/g))
      const all = points(large.lines[index].d)
      expect([...points(line.d)].filter(point => !all.has(point))).toEqual([])
    })
  })
  it('makes a shadow fade out and add up to its strength', () => {
    for (const spec of Object.values(DESK_SHADOWS)) {
      const layers = shadowLayers(spec)
      expect(layers.map(layer => layer.growth)).toEqual(layers.map(layer => layer.growth).toSorted((a, b) => b - a))
      expect(1 - layers.reduce((light, layer) => light * (1 - layer.opacity), 1)).toBeCloseTo(spec.opacity, 2)
      expect(layers[0].offset.x).toBeGreaterThan(0)
      expect(layers[0].offset.y).toBeGreaterThan(0)
    }
  })
})

describe('the desk in the image settings', () => {
  const layout = template('ansi-60')
  const initial = createInitialImageExportSettings(layout)
  it('changes the identity with everything that is drawn, and not while it is off', () => {
    const identity = (desk: Partial<ImageDeskSettings>) => imageSettingsIdentity({ ...initial, desk: { ...INITIAL_IMAGE_DESK, ...desk } })
    expect(identity({ color: 'black', mat: '900x400' })).toBe('0.5|document|1|1|0.25|0|0')
    const all = [{ show: false }, { show: true }, ...[{ color: 'white' }, { mat: '600x300' }, { mouse: false }, { aspectRatio: '1:1' }].map(item => ({ show: true, ...item }))] as Partial<ImageDeskSettings>[]
    expect(new Set(all.map(identity)).size).toBe(all.length)
  })
  it('says so when its code is not loaded', () => {
    expect(() => prepareImageExport(layout, { ...initial, desk: { ...INITIAL_IMAGE_DESK, show: true } }, FONT)).toThrow('not loaded')
  })
})
