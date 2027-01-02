import { describe, expect, it } from 'vitest'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { localToWorld } from '../../../core/geometry/transform'
import { exportKle } from '../../../core/io/kle/export'
import { importKle } from '../../../core/io/kle/import'
import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { serializeNumber } from '../../../core/io/toml/serialize'
import { createDefaultLayout } from '../../../core/model/defaults'
import { layoutItems } from '../../../core/model/items'
import type { Key } from '../../../core/model/layout'
import { mmToU } from '../../../core/units/measurement'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { KEY_PITCHES, KEY_PITCH_SCALE } from '../palette/keyPitch'
import { KEY_PALETTE_PRESETS } from '../palette/presets'
import { templateLayout } from './templateFixture'

/** Keys, and the size in u at the 1u pitch. Cornix LP counts the corners of its turned keys. */
const products = [
  ['hhkb-ansi', 60, 15, 5], ['hhkb-jis', 69, 15, 5],
  ['lofree-flow-lite2-84-ansi', 84, 16, 6], ['lofree-flow-lite2-84-jis', 89, 16, 6],
  ['lofree-flow-lite2-100-ansi', 100, 19, 6], ['lofree-flow-lite2-100-jis', 105, 19, 6],
  ['jiffy75-lp', 75, 19.5, 6.25], ['cornix-lp', 48, 18.5, 4.856412],
] as const
const cases = KEY_PITCHES.flatMap(pitch => products.map(product => [product[0], pitch, ...product.slice(1)] as [string, typeof pitch, number, number, number]))

const center = ({ position, rotation, shape: { primary } }: Key) => localToWorld({ x: primary.width / 2, y: primary.height / 2 }, position, rotation)
const geometry = (keys: readonly Key[]) => keys.map(({ position: { x, y }, rotation, shape: { primary } }) =>
  [x, y, rotation, primary.width, primary.height].map(serializeNumber).join(' ')).sort()
const boxes = ({ position: { x, y }, shape: { primary, secondary } }: Key) => [{ x, y, ...primary },
  ...(secondary ? [{ x: x + secondary.offsetX, y: y + secondary.offsetY, width: secondary.width, height: secondary.height }] : [])]
const overlap = (a: Key, b: Key) => boxes(a).some(p => boxes(b).some(q => p.x + p.width > q.x + 1e-5 && q.x + q.width > p.x + 1e-5
  && p.y + p.height > q.y + 1e-5 && q.y + q.height > p.y + 1e-5))
/** The labels of the keys that begin at a height, from left to right. */
const labels = (id: string, y: number) => templateLayout(id).keys.filter(key => key.position.y === y)
  .sort((a, b) => a.position.x - b.position.x).map(key => key.legend.text.center ?? '').join(' ')

/** At the 1u pitch. */
const knobs: Record<string, readonly [x: number, y: number][]> = { 'jiffy75-lp': [[0, 0], [18.5, 0]], 'cornix-lp': [[6.2, 2], [11.3, 2]] }

describe('product templates', () => {
  it.each(cases)('%s at %s has its knobs: the footprints at the pitch, the diameter as it is', (id, pitch) => {
    const scale = KEY_PITCH_SCALE[pitch], at = (value: number) => Number((value * scale).toFixed(6))
    const { parts } = templateLayout(id, pitch)
    expect(parts.map(part => part.position)).toEqual((knobs[id] ?? []).map(([x, y]) => ({ x: at(x), y: at(y) })))
    for (const part of parts) expect(part).toMatchObject({ kind: 'encoder', push: true, rotation: 0, color: '#C9CCD1',
      shape: { primary: { width: at(1), height: at(1) } }, circle: { diameter: mmToU(15) } })
    const text = exportToml(templateLayout(id, pitch))
    expect(text.ok && text.text.match(/^diameter = .*$/gm)).toEqual(parts.length ? parts.map(() => 'diameter = "15mm"') : null)
  })
  it.each(cases)('%s at %s has %i keys on %d by %d u, and no error', (id, pitch, count, width, height) => {
    const layout = templateLayout(id, pitch), reference = templateLayout(id), scale = KEY_PITCH_SCALE[pitch]
    expect(layout.keys).toHaveLength(count)
    expect(new Set(layout.keys.map(key => key.id)).size).toBe(count)
    expect(validateKeyboardLayout(layout)).toEqual([])
    const bounds = computeSelectionBounds(layoutItems(layout))!
    expect([bounds.minX, bounds.minY]).toEqual([0, 0])
    expect(bounds.maxX).toBeCloseTo(width * scale, 5)
    expect(bounds.maxY).toBeCloseTo(height * scale, 5)
    const defaults = createDefaultLayout({ name: '' }), grid = { '1u': .25, '17mm': .2231, '16mm': .21 }[pitch]
    expect([layout.metadata, layout.appearance, layout.groups, layout.tags]).toEqual([defaults.metadata, defaults.appearance, [], []])
    expect(layout.editor).toEqual({ ...defaults.editor, gridSpacing: { x: grid, y: grid } })
    expect(layout).not.toHaveProperty('templateId')
    layout.keys.forEach((key, index) => {
      const source = reference.keys[index]
      expect([key.keycapStyle, key.switchMount]).toEqual(pitch === '1u'
        ? [{ profile: 'DSA', color: '#F5F3ED' }, 'mx'] : [{ profile: 'LAK', color: '#F5F3ED' }, 'choc-v2'])
      expect([key.legend, key.rotation, key.tagIds]).toEqual([source.legend, source.rotation, source.tagIds])
      for (const [value, original] of [[key.position.x, source.position.x], [key.position.y, source.position.y],
        [key.shape.primary.width, source.shape.primary.width], [key.shape.primary.height, source.shape.primary.height]]) {
        expect(value).toBe(Number((original * scale).toFixed(6)))
        if (id !== 'cornix-lp') expect(value / grid).toBeCloseTo(Math.round(value / grid), 6)
      }
    })
  })
  it.each(cases.filter(([id]) => id !== 'cornix-lp'))('%s at %s has no keys over each other', (id, pitch) => {
    const { keys } = templateLayout(id, pitch)
    expect(keys.flatMap((a, index) => keys.slice(index + 1).filter(b => overlap(a, b)).map(b => [a.id, b.id]))).toEqual([])
  })
  it.each(cases)('%s at %s comes back from TOML in place', (id, pitch) => {
    const layout = templateLayout(id, pitch), toml = exportToml(layout)
    if (!toml.ok) throw new Error('TOML export')
    const back = importToml(toml.text)
    if (!back.ok) throw new Error('TOML import')
    expect(geometry(back.layout.keys)).toEqual(geometry(layout.keys))
    expect(back.layout.tags).toEqual(layout.tags)
    expect(exportToml(back.layout)).toEqual(toml)
  })
  it.each(cases.filter(([id]) => id === 'cornix-lp' || id === 'jiffy75-lp'))('%s at %s comes back from KLE JSON in place', (id, pitch) => {
    const layout = templateLayout(id, pitch), kle = exportKle(layout)
    if (!kle.ok) throw new Error('KLE export')
    const back = importKle(kle.text)
    if (!back.ok) throw new Error('KLE import')
    expect(back.layout.keys).toHaveLength(layout.keys.length)
    const sorted = (keys: readonly Key[]) => keys.map(key => ({ ...center(key), rotation: key.rotation })).sort((a, b) => a.x - b.x || a.y - b.y)
    const expected = sorted(layout.keys)
    sorted(back.layout.keys).forEach((key, index) => {
      expect(key.x).toBeCloseTo(expected[index].x, 5)
      expect(key.y).toBeCloseTo(expected[index].y, 5)
      expect(key.rotation).toBeCloseTo(expected[index].rotation, 6)
    })
  })
  it.each(KEY_PITCHES.flatMap(pitch => ['hhkb-jis', 'lofree-flow-lite2-84-jis', 'lofree-flow-lite2-100-jis'].map(id => [id, pitch] as const)))('%s at %s has one ISO Enter, both rectangles made smaller alike', (id, pitch) => {
    const [iso, ...others] = templateLayout(id, pitch).keys.filter(key => key.shape.secondary)
    expect(others).toEqual([])
    const { primary, secondary } = KEY_PALETTE_PRESETS.find(preset => preset.id === 'iso-enter')!.shape, scale = KEY_PITCH_SCALE[pitch]
    for (const [value, source] of [[iso.position.x, 13.75], [iso.shape.primary.width, primary.width], [iso.shape.primary.height, primary.height],
      [iso.shape.secondary!.offsetX, secondary!.offsetX], [iso.shape.secondary!.offsetY, secondary!.offsetY],
      [iso.shape.secondary!.width, secondary!.width], [iso.shape.secondary!.height, secondary!.height]]) expect(value).toBeCloseTo(source * scale, 9)
  })
  it('turns the thumb keys of Cornix LP inward and down, where the firmware has them', () => {
    const turned = templateLayout('cornix-lp').keys.filter(key => key.rotation).sort((a, b) => a.position.x - b.position.x)
    expect(turned.map(key => key.rotation)).toEqual([8, 16, 344, 352])
    // From the table of the firmware, half a unit to the left.
    const centers = [[5.285, 4.004], [6.394, 4.238], [12.106, 4.238], [13.215, 4.004]]
    turned.forEach((key, index) => {
      expect(Math.abs(center(key).x - centers[index][0])).toBeLessThan(.001)
      expect(Math.abs(center(key).y - centers[index][1])).toBeLessThan(.001)
    })
  })
  it('puts the legends where the products have them', () => {
    expect(labels('hhkb-ansi', 4)).toBe('Alt ◇  ◇ Alt')
    expect(labels('hhkb-jis', 4)).toBe('Fn 半角/\n全角 ◇ Alt 無変換  変換 かな Alt Fn ← ↓ →')
    expect(labels('lofree-flow-lite2-84-jis', 1)).toBe('半角/\n全角 1 2 3 4 5 6 7 8 9 0 - ^ ¥ ← Home')
    expect(labels('lofree-flow-lite2-84-ansi', 1)).toBe('~ 1 2 3 4 5 6 7 8 9 0 - = ← Home')
    expect(labels('lofree-flow-lite2-100-ansi', 1)).toBe('~ 1 2 3 4 5 6 7 8 9 0 - = ← Num / * -')
    expect(labels('lofree-flow-lite2-100-jis', 1)).toBe('半角/\n全角 1 2 3 4 5 6 7 8 9 0 - ^ ¥ ← Num / * -')
    expect(labels('hhkb-jis', 0)).toBe('Esc 1 2 3 4 5 6 7 8 9 0 - ^ ¥ BS')
    expect(labels('jiffy75-lp', 1)).toBe('Esc ~ 1 2 3 4 5 6 7 8 9 0 - = Delete Home')
    expect(labels('lofree-flow-lite2-84-ansi', 5)).toBe('Ctrl Win Alt  Alt Fn Ctrl ← ↓ →')
    expect(labels('lofree-flow-lite2-100-ansi', 4)).toBe('Shift Z X C V B N M , . / Shift ↑ 1 2 3 Enter')
    expect(labels('lofree-flow-lite2-100-jis', 4)).toBe('Shift Z X C V B N M , . / \\ Shift ↑ 1 2 3 Enter')
    expect(labels('lofree-flow-lite2-100-jis', 5)).toBe('Ctrl Win Alt 無変換   変換 かな Ctrl Fn ← ↓ → 0 .')
    expect(labels('jiffy75-lp', 3)).toBe("F2 Caps A S D F G H J K L ; ' Return PgDn")
  })
})
