import { describe, expect, it } from 'vitest'
import { encodersOf } from './encoder'
import { createDefaultEncoder, createDefaultKey, createDefaultLayout } from '../../model/defaults'
import { computeSelectionBounds } from '../../geometry/selection'
import { mmToU } from '../../units/measurement'
import { encoderNumber } from './encoder'
import { exportKle } from './export'
import { importKle } from './import'

/** The `layouts.keymap` of the VIA definition of the Jiffy75 LP. */
const jiffyVia = [
  ['4,7\n\n\n\n\n\n\n\n\ne0', { x: 15.75 }, '9,7\n\n\n\n\n\n\n\n\ne1'],
  ['0,0', '0,1', '0,2', '0,3', '0,4', '0,5', '0,6', '0,7', { x: 0.75 }, '5,0', '5,1', '5,2', '5,3', '5,4', '5,5', { w: 2 }, '5,6', '5,7'],
  ['1,0', { w: 1.5 }, '1,1', '1,2', '1,3', '1,4', '1,5', '1,6', { x: 0.75 }, '6,0', '6,1', '6,2', '6,3', '6,4', '6,5', '6,6', { w: 1.5 }, '6,7', '6,8'],
  ['2,0', { w: 1.75 }, '2,1', '2,2', '2,3', '2,4', '2,5', '2,6', { x: 0.75 }, '7,0', '7,1', '7,2', '7,3', '7,4', '7,5', { w: 2.25 }, '7,6', '7,7'],
  ['3,0', { w: 2.25 }, '3,1', '3,2', '3,3', '3,4', '3,5', '3,6', { x: 0.75 }, '8,0', '8,1', '8,2', '8,3', '8,4', { w: 1.75 }, '8,5', '8,6', '8,7'],
  ['4,0', { w: 1.25 }, '4,1', { w: 1.25 }, '4,2', { w: 1.25 }, '4,3', { x: 7.75 }, '9,2', { w: 1.25 }, '9,3', '9,4', '9,5', '9,6'],
  [{ y: -0.75, x: 5 }, '4,4', { w: 2.25 }, '4,5', { x: 0.75, w: 2.25 }, '9,0', '9,1'],
]
const read = (text: string) => {
  const result = importKle(text)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result.layout
}
const write = (layout: Parameters<typeof exportKle>[0]) => {
  const result = exportKle(layout)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result
}
const key = (center: string) => {
  const made = createDefaultKey({ id: 'key-1', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  made.legend.text.center = center
  return made
}

describe('knobs in KLE JSON', () => {
  it('are the keys with e and a number in the centre, as VIA writes them', () => {
    const { keys, ...rest } = read(JSON.stringify(jiffyVia)), parts = encodersOf(rest)
    expect(keys).toHaveLength(75)
    expect(parts.map(part => [part.position, part.push, part.circle.diameter, part.shape.primary])).toEqual(
      [0, 16.75].map(x => [{ x, y: 0 }, true, mmToU(15), { width: 1, height: 1 }]))
  })
  it.each([['e0', 0], ['e12', 12], ['e', undefined], ['E0', undefined], ['e0 ', undefined], ['e0\n', undefined], ['ex', undefined], [undefined, undefined]])(
    'reads %j as encoder %s', (legend, number) => { expect(encoderNumber(legend)).toBe(number) })
  it('have no push switch where the top left is empty, and come in the order of their numbers', () => {
    const at4 = '\n'.repeat(9)
    const { keys, ...rest } = read(JSON.stringify([[at4 + 'e1', '0,1' + at4 + 'e0', at4 + 'e']])), parts = encodersOf(rest)
    expect(parts.map(part => [part.position.x, part.push])).toEqual([[1, true], [0, false]])
    expect(keys).toHaveLength(1)
  })
  it('come back with their place, angle and footprint, and the loss is told', () => {
    const layout = createDefaultLayout({ name: '' })
    layout.keys = [key('A')]
    layout.parts = [
      { ...createDefaultEncoder({ id: 'encoder-1', position: { x: 3, y: 1 } }), push: true },
      { ...createDefaultEncoder({ id: 'encoder-2', position: { x: 5.25, y: 2.5 }, primary: { width: 1.5, height: 1.25 } }), rotation: 20, color: '#112233' },
    ]
    const { text, issues } = write(layout)
    expect([...text.matchAll(/e(\d)"/g)].map(match => match[1])).toEqual(['0', '1'])
    expect(issues.filter(issue => issue.code === 'kle.export.encoder_loss')).toHaveLength(1)
    const back = read(text)
    expect(back.keys).toHaveLength(1)
    back.parts.forEach((part, index) => {
      const source = layout.parts[index]
      expect(part.position.x).toBeCloseTo(source.position.x, 5)
      expect(part.position.y).toBeCloseTo(source.position.y, 5)
      expect(part.rotation).toBeCloseTo(source.rotation, 5)
      expect(part.shape).toEqual(source.shape)
    })
  })
  it('can be all there is', () => {
    const parts = [createDefaultEncoder({ id: 'encoder-1', position: { x: 2, y: 1 } })]
    expect(read(write({ ...createDefaultLayout({ name: '' }), parts }).text)).toMatchObject({ keys: [], parts: [{ position: { x: 2, y: 1 } }] })
  })
  it('leaves the text of a key labelled e0 as it is, and warns that it comes back as a knob', () => {
    const plain = write({ ...createDefaultLayout({ name: '' }), keys: [key('A')] })
    const { text, issues } = write({ ...createDefaultLayout({ name: '' }), keys: [key('e0')] })
    expect(text).toBe(plain.text.replace('"A"', '"e0"'))
    expect(issues.map(issue => issue.code)).toContain('kle.export.key_read_as_encoder')
    expect(plain.issues.map(issue => issue.code)).not.toContain('kle.export.key_read_as_encoder')
    expect(read(text)).toMatchObject({ keys: [], parts: [{ kind: 'encoder' }] })
  })
  it('keep the keys of a layout where they are', () => {
    const source = read(JSON.stringify(jiffyVia)), moved = { ...source, parts: source.parts.map(part => ({ ...part, position: { ...part.position, y: -1 } })) }
    const back = read(write(moved).text)
    const bounds = computeSelectionBounds(back.keys)!, expected = computeSelectionBounds(source.keys)!
    for (const side of ['minX', 'minY', 'maxX', 'maxY'] as const) expect(bounds[side]).toBeCloseTo(expected[side], 5)
    expect(back.parts.map(part => part.position)).toEqual([{ x: 0, y: -1 }, { x: 16.75, y: -1 }])
  })
})
