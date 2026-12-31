import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Bounds } from '../geometry/rect'
import { createDefaultKey, createDefaultLayout } from '../model/defaults'
import type { KeyboardLayout } from '../model/layout'
import { LAYOUT_TEMPLATES } from '../../features/layout-editor/templates/layoutTemplates'
import * as caseVisual from './caseVisual'
import { contrastRatio, mixColor } from './color'
import * as deskScene from './deskScene'
import { DESK_COLORS_HEX, DESK_SHADOWS, DESK_SURFACE, DESK_TOKENS, deskMatSize, matDaylightShare, matStitching, placeDeskName, shadowReach } from './deskScene'
import { computeDeskPngBounds, createInitialImageExportSettings, DESK_ASPECT_RATIOS, DESK_COLORS, DESK_MATS, DESK_PNG_WIDTHS, finalizeImageBounds, imageSettingsIdentity,
  INITIAL_IMAGE_CASE, INITIAL_IMAGE_DESK, pngDimensionsWithinProductLimit, preliminaryPngBounds, prepareImageExport, SVG_PIXELS_PER_U } from './imageExport'
import type { ImageDeskSettings, ImageExportSettings } from './imageExport'

const FONT = { fontFamily: 'sans-serif', fontWeight: 400, fontStyle: 'normal', ascentEm: .905, descentEm: .212 } as const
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
  it('is 600 x 300 mm at first', () => { expect(INITIAL_IMAGE_DESK.mat).toBe('600x300') })
  it.each(DESK_MATS)('of %s mm has a seam 4 mm inside its edge that closes on a whole stitch', mat => {
    const { scene } = prepare(template('ansi-60'), { mat })
    const { d, length, dash, gap, count } = matStitching(scene.mat)
    // Walk along the path: straight sides and quarter circles.
    const start = d.match(/^M([-\d.]+) ([-\d.]+)/)!.slice(1).map(Number)
    let [x, y] = start, walked = 0
    const seen = { minX: x, minY: y, maxX: x, maxY: y }
    for (const [, command, args] of d.slice(1).matchAll(/([HVA])([^HVAZ]+)/g)) {
      const n = args.split(' ').map(Number), [toX, toY] = command === 'H' ? [n[0], y] : command === 'V' ? [x, n[0]] : n.slice(-2)
      if (command === 'A') { expect(Math.abs(toX - x)).toBeCloseTo(n[0], 3); expect(Math.abs(toY - y)).toBeCloseTo(n[0], 3) }
      walked += command === 'A' ? Math.PI / 2 * n[0] : Math.hypot(toX - x, toY - y); [x, y] = [toX, toY]
      seen.minX = Math.min(seen.minX, x); seen.minY = Math.min(seen.minY, y); seen.maxX = Math.max(seen.maxX, x); seen.maxY = Math.max(seen.maxY, y)
    }
    expect([x, y]).toEqual(start)
    const inset = 4 / 19.05
    expect([seen.minX - scene.mat.minX, seen.minY - scene.mat.minY, scene.mat.maxX - seen.maxX, scene.mat.maxY - seen.maxY]).toEqual(Array(4).fill(expect.closeTo(inset, 4)))
    expect(walked).toBeCloseTo(length, 3)
    expect(Number.isInteger(count)).toBe(true)
    // What is left over at the end is far below a pixel.
    expect(Math.abs(count * (dash + gap) - walked)).toBeLessThan(.001)
    expect((dash + DESK_TOKENS.stitchWidth) * 19.05).toBeCloseTo(3, 1)
    expect((gap - DESK_TOKENS.stitchWidth) * 19.05).toBeCloseTo(1.5, 1)
  })
  it('has a seam that shows on every colour, and does not shout', () => {
    for (const background of ['#FFFFFF', '#F1F0EC', '#E8E8E8', '#D3B188', '#808080', '#3E5C76', '#3A3B40', '#1F1F22', '#000000']) {
      const layout = template('ansi-60')
      layout.appearance.backgroundColor = background
      const { stitchColor } = prepare(layout).scene
      // The leather hides a thread on a dark mat that is only a little lighter.
      const [least, most] = ['#3E5C76', '#3A3B40', '#1F1F22', '#000000'].includes(background) ? [3, 4.5] : [1.4, 2.6]
      expect(contrastRatio(stitchColor, background)).toBeGreaterThanOrEqual(least)
      expect(contrastRatio(stitchColor, background)).toBeLessThan(most)
    }
  })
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
  it.each(DESK_COLORS)('can be told from the %s desk, whatever its colour', color => {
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
  it('moves the mouse closer where the mat would not show beside them', () => {
    const gap = (layout: KeyboardLayout, mat: ImageDeskSettings['mat'] = '600x300') => { const { scene } = prepare(layout, { mat }); return { scene, gap: scene.mouse!.bounds.minX - scene.keyboard.maxX } }
    expect(gap(template('ansi-60')).gap).toBeCloseTo(3, 9)
    const full = gap(template('ansi-full'))
    expect(full.gap).toBeLessThan(3)
    expect(full.gap).toBeGreaterThanOrEqual(1.5)
    expect([full.scene.keyboard.minX - full.scene.mat.minX, full.scene.mat.maxX - full.scene.mouse!.bounds.maxX]).toEqual([expect.closeTo(1, 9), expect.closeTo(1, 9)])
    expect(full.scene.overflows).toBe(false)
    expect(gap(template('ansi-full'), '800x400').gap).toBeCloseTo(3, 9)
    const wider = gap(wide(28))
    expect([wider.gap, wider.scene.overflows]).toEqual([expect.closeTo(1.5, 9), true])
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
  it.each([[wide(34), true], [wide(3, 18), true], [wide(26), false], [wide(27), true]])('is noticed (%#)', (layout, overflows) => {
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

describe('the names on the desk', () => {
  const named = (id: string, name: string, author: string, desk: Partial<ImageDeskSettings> = {}) => {
    const layout = template(id)
    layout.metadata.name = name; layout.metadata.author = author
    return prepare(layout, desk, { showTitleInImage: true, showAuthorInImage: true })
  }
  // As high as the lines are drawn; the width would be measured.
  const size = (lines: number, fontSize: number, wide = 8) => ({ width: wide, height: (1.28 + (lines - 1) * 1.2) * fontSize })
  const image = (scene: deskScene.DeskScene, ratio: ImageDeskSettings['aspectRatio'] = '16:9') => finalizeImageBounds(scene.image, 0, SVG_PIXELS_PER_U, ratio)!.viewBox

  it('are larger than in a plain image, and lie above and below the mat, in line with its ends', () => {
    for (const mat of DESK_MATS) for (const ratio of DESK_ASPECT_RATIOS) for (const lines of [1, 2, 5]) {
      const { scene } = named('ansi-60', Array(lines).fill('n').join('\n'), Array(lines).fill('a').join('\n'), { mat })
      expect([scene.titleFontSize, scene.authorFontSize]).toEqual([.9, .5])
      const all = image(scene, ratio)
      const title = placeDeskName('title', size(lines, .9), scene).bounds, author = placeDeskName('author', size(lines, .5), scene).bounds
      expect(title.minX).toBeCloseTo(scene.mat.minX, 9)
      expect(author.maxX).toBeCloseTo(scene.mat.maxX, 9)
      // As close to the mat in every shape of image.
      expect(scene.mat.minY - title.maxY).toBeCloseTo(.6, 9)
      expect(author.minY - scene.mat.maxY).toBeCloseTo(.6, 9)
      for (const bounds of [title, author]) {
        expect([inside(bounds, all), apart(bounds, scene.mat)]).toEqual([true, true])
        expect(Math.min(bounds.minY - all.minY, all.maxY - bounds.maxY)).toBeGreaterThanOrEqual(.5 - 1e-3)
      }
    }
  })
  it('make the desk larger only when they need it, and not while they are hidden', () => {
    const plain = prepare(template('ansi-60')).scene, one = named('ansi-60', 'n', 'a').scene, author = named('ansi-60', '', 'a').scene, three = named('ansi-60', 'n\nn\nn', 'a').scene
    expect(author.image).toEqual(plain.image)
    // .6 u from the mat, the line, and .5 u to the edge: a little more than the 2 u of the desk without a name.
    expect(one.mat.minY - one.image.minY).toBeCloseTo(.6 + 1.28 * .9 + .5, 9)
    expect(width(one.image)).toBe(width(plain.image))
    expect(height(three.image)).toBeGreaterThan(height(plain.image) + 2)
    expect(middle(three.image).y).toBeCloseTo(middle(three.mat).y, 9)
    const layout = template('ansi-60')
    layout.metadata.name = 'n\nn\nn'
    expect(prepare(layout).scene.image).toEqual(plain.image)
  })
  it('are drawn smaller when they are longer than the mat', () => {
    const { scene } = named('ansi-60', 'n', 'a')
    for (const role of ['title', 'author'] as const) {
      const { bounds, scale } = placeDeskName(role, size(1, .9, 2 * width(scene.mat)), scene)
      expect(scale).toBeCloseTo(.5, 9)
      expect([bounds.minX, bounds.maxX]).toEqual([expect.closeTo(scene.mat.minX, 9), expect.closeTo(scene.mat.maxX, 9)])
    }
  })
  it('are white on the dark wood', () => { expect(prepare(template('ansi-60'), { color: 'dark-wood' }).prepared.metadataColor).toBe('#FFFFFF') })

  interface Tones { readonly sha256: string; readonly columns: number; readonly rows: number; readonly colors?: string[]; readonly opacity?: number[] }
  const tones = JSON.parse(readFileSync('scripts/desk-images/tones.json', 'utf8')) as Record<string, Tones>
  it('are checked against the pictures that are there', () => {
    for (const [file, { sha256 }] of Object.entries(tones)) {
      expect([file, createHash('sha256').update(readFileSync('src/shared/desk-images/' + file)).digest('hex')]).toEqual([file, sha256])
    }
  })
  it.each(DESK_COLORS)('read on the %s desk, on the worst tenth of what is below them', color => {
    for (const ratio of DESK_ASPECT_RATIOS) for (const mat of DESK_MATS) {
      const { scene, prepared } = (() => {
        const layout = template('ansi-60')
        layout.metadata.name = 'n'; layout.metadata.author = 'a'
        return prepare(layout, { color, mat, aspectRatio: ratio }, { showTitleInImage: true, showAuthorInImage: true })
      })()
      const all = image(scene, ratio), wood = tones[`${color.split('-').reverse().join('-')}-${ratio === '1:1' ? '1x1' : '4x3'}.jpg`]
      // Where a place of the image is in a picture that fills it, cut at the top and the bottom or at the sides.
      const part = ({ columns, rows }: Tones, own: number, x: number, y: number) => {
        const shape = width(all) / height(all), across = Math.min(1, shape / own), down = Math.min(1, own / shape)
        const u = .5 + ((x - all.minX) / width(all) - .5) * across, v = .5 + ((y - all.minY) / height(all) - .5) * down
        return Math.floor(v * rows) * columns + Math.floor(u * columns)
      }
      // A name of six wide characters has the 4.5 of WCAG. One that goes on into the light in the middle of the dark wood has a little less; at .9 u it is large text, which needs 3.
      for (const [{ bounds }, least] of [[placeDeskName('title', size(1, .9, 5.5), scene), 4.5], [placeDeskName('title', size(1, .9, 16), scene), 4.2], [placeDeskName('author', size(1, .5, 5.5), scene), 4.5]] as const) {
        const contrasts: number[] = []
        for (let x = bounds.minX; x <= bounds.maxX; x += .25) for (let y = bounds.minY; y <= bounds.maxY; y += .25) {
          const desks = wood ? wood.colors![part(wood, ratio === '1:1' ? 1 : 4 / 3, x, y)].split(' ') : [DESK_COLORS_HEX[color]]
          const strength = (file: string) => tones[file].opacity![part(tones[file], 16 / 9, x, y)] * DESK_SURFACE.daylight[color]
          const lit = (desk: string) => mixColor(mixColor(desk, '#000000', strength('daylight-dark.webp')), '#FFFFFF', strength('daylight-bright.webp'))
          contrasts.push(...desks.map(desk => contrastRatio(prepared.metadataColor, lit(desk))))
        }
        expect([color, ratio, mat, contrasts.toSorted((a, b) => a - b)[Math.floor(contrasts.length / 10)]]).toEqual([color, ratio, mat, expect.toSatisfy((value: number) => value >= least)])
      }
    }
  })
})

describe('the shadows and the light', () => {
  const wideOnes = () => { const { mat, keys, keyboard, mouse } = DESK_SHADOWS; return [mat[0], keys[0], keyboard[0], mouse[0]] }
  it('gives everything a wide shadow and a narrow one where it touches', () => {
    expect(Object.keys(DESK_SHADOWS).toSorted()).toEqual(['keyboard', 'keys', 'keysInCase', 'mat', 'mouse'])
    for (const [thrown, touching] of Object.values(DESK_SHADOWS)) {
      expect(thrown.blur).toBeGreaterThan(2 * touching.blur)
      expect(Math.hypot(thrown.offset.x, thrown.offset.y)).toBeGreaterThan(2 * Math.hypot(touching.offset.x, touching.offset.y))
    }
  })
  it('gives a longer shadow to what is higher, all in one direction', () => {
    const long = ({ offset }: deskScene.ShadowSpec) => Math.hypot(offset.x, offset.y)
    expect(wideOnes().map(long)).toEqual(wideOnes().map(long).toSorted((a, b) => a - b))
    for (const { offset } of wideOnes()) expect(offset.y / offset.x).toBeCloseTo(1.28, 1)
  })
  it('knows how far a shadow reaches: past its offset and three times its blur', () => {
    for (const spec of Object.values(DESK_SHADOWS).flat()) expect(shadowReach(spec)).toBeGreaterThanOrEqual(Math.max(spec.offset.x, spec.offset.y) + 3 * spec.blur)
  })
  it('shows less light on a darker mat, and all of it on a light one', () => {
    expect(['#F1F0EC', '#E8E8E8', '#D8D8D4'].map(matDaylightShare)).toEqual([1, 1, 1])
    const dark = ['#8A8A8A', '#3E5C76', '#26364F', '#000000'].map(matDaylightShare)
    expect(dark).toEqual(dark.toSorted((a, b) => b - a))
    expect([dark[0] < 1, dark[3]]).toEqual([true, .4])
  })
})

describe('the keys on the desk', () => {
  it('differ a little in lightness, by their place alone', () => {
    const levels = (layout: KeyboardLayout) => prepare(layout).scene.keyTops.map(top => top.level)
    const first = levels(template('ansi-full'))
    expect(levels(template('ansi-full'))).toEqual(first)
    expect(new Set(first).size).toBeGreaterThan(5)
    for (const level of first) { expect(Math.abs(level)).toBeLessThanOrEqual(1); expect(Number.isInteger(level * 4)).toBe(true) }
    // The colour, the legend and the other keys do not matter.
    const changed = template('ansi-full')
    changed.keys = changed.keys.slice(10)
    for (const key of changed.keys) { if (key.keycapStyle.profile !== 'JEWEL') key.keycapStyle.color = '#303034'; key.legend.text = {} }
    expect(levels(changed)).toEqual(first.slice(10))
  })
  it('have their tops where they are drawn, turned with the key', () => {
    const layout = { ...wide(2), keys: [{ ...wide(2).keys[0], rotation: 90 }] }
    const { scene } = prepare(layout), numbers = scene.keyTops[0].d.match(/[-\d.]+ [-\d.]+(?=[LQAZ]|$)/g)!.map(pair => pair.split(' ').map(Number))
    const xs = numbers.map(pair => pair[0]), ys = numbers.map(pair => pair[1]), { minX, maxX, minY, maxY } = prepare(layout, {}, noCase).scene.keyboard
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(Math.max(...xs) - Math.min(...xs))
    expect([Math.min(...xs) >= minX, Math.max(...xs) <= maxX, Math.min(...ys) >= minY, Math.max(...ys) <= maxY]).toEqual([true, true, true, true])
  })
  it('have no grain when they are jewels', () => {
    const layout = template('ansi-60')
    for (const key of layout.keys.slice(0, 5)) key.keycapStyle = { profile: 'JEWEL', baseColor: '#123456', stoneColor: '#FF0000' }
    const { scene } = prepare(layout)
    expect(scene.allKeyShape.match(/M/g)).toHaveLength(layout.keys.length)
    expect(scene.plainKeyShape.match(/M/g)).toHaveLength(layout.keys.length - 5)
    expect(scene.keyTops).toHaveLength(layout.keys.length)
  })
})

describe('the desk in the image settings', () => {
  const layout = template('ansi-60')
  const initial = createInitialImageExportSettings(layout)
  it('changes the identity with everything that is drawn, and not while it is off', () => {
    const identity = (desk: Partial<ImageDeskSettings>) => imageSettingsIdentity({ ...initial, desk: { ...INITIAL_IMAGE_DESK, ...desk } })
    expect(identity({ color: 'black', mat: '900x400' })).toBe('0.5|document|1|1|0.25|0|0')
    const all = [{ show: false }, { show: true }, ...[{ color: 'dark-wood' }, { color: 'white' }, { mat: '800x400' }, { mouse: false }, { aspectRatio: '1:1' }].map(item => ({ show: true, ...item }))] as Partial<ImageDeskSettings>[]
    expect(new Set(all.map(identity)).size).toBe(all.length)
  })
  it('starts with the light wood, of four desks', () => { expect([INITIAL_IMAGE_DESK.color, DESK_COLORS]).toEqual(['light-wood', ['light-wood', 'dark-wood', 'white', 'black']]) })
  it('says so when its code is not loaded', () => {
    expect(() => prepareImageExport(layout, { ...initial, desk: { ...INITIAL_IMAGE_DESK, show: true } }, FONT)).toThrow('not loaded')
  })
})
