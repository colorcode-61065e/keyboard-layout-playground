import { describe, expect, it } from 'vitest'
import { createDefaultKey } from '../../../core/model/defaults'
import type { Key } from '../../../core/model/layout'
import { addSecondary, removeSecondary, setAbsoluteRotation, setJewelColor, setKeyPosition,
  setPrimarySize, setProfile, setProfileRow, setSecondaryValue, setStandardColor, setStepped,
  setSwitchMount } from './keyPropertyOperations'

function key(): Key {
  return { ...createDefaultKey({ id: 'key-17', position: { x: -1, y: 2 }, primary: { width: 1.25, height: 2 },
    secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped: false }), rotation: 30,
    kleRoundTrip: { originalPosition: { x: -1, y: 2 }, originalRotation: { x: 0, y: 0, angle: 30 } } }
}
const apply = (source: Key, operation: ReturnType<typeof setKeyPosition>) => operation.update(source)

describe('Key property candidate operations', () => {
  it('edits Position and Primary size without snap or changing unrelated Formal values', () => {
    const source = key()
    const moved = apply(source, setKeyPosition(source.id, 'x', 1.137))
    const sized = apply(moved, setPrimarySize(source.id, 'width', .89))
    expect(sized.position).toEqual({ x: 1.137, y: 2 })
    expect(sized.shape.primary).toEqual({ width: .89, height: 2 })
    expect(sized.rotation).toBe(30)
    expect(sized.shape.secondary).toEqual(source.shape.secondary)
    expect(sized.kleRoundTrip).toBe(source.kleRoundTrip)
  })

  it('adds a redundant Secondary and never changes stepped', () => {
    const source = { ...key(), shape: { primary: { width: 1.25, height: 2 }, stepped: true } }
    expect(apply(source, addSecondary(source.id)).shape).toEqual({ primary: source.shape.primary, stepped: true,
      secondary: { offsetX: 0, offsetY: 0, width: 1.25, height: 2 } })
  })

  it('edits negative Secondary offset and independent size', () => {
    const source = key()
    const offset = apply(source, setSecondaryValue(source.id, 'offsetX', -2.5))
    const width = apply(offset, setSecondaryValue(source.id, 'width', .84))
    expect(width.shape.secondary).toEqual({ offsetX: -2.5, offsetY: 0, width: .84, height: 1 })
    expect(width.shape.primary).toEqual(source.shape.primary)
  })

  it('removes only Secondary even when stepped remains true', () => {
    const source = apply(key(), setStepped('key-17', true))
    expect(apply(source, removeSecondary(source.id)).shape).toEqual({ primary: source.shape.primary, stepped: true })
  })

  it.each([[90, 90], [-45, 315], [360, 0], [450, 90], [22.5, 22.5]] as const)('sets absolute rotation %s -> %s without pivot geometry', (input, expected) => {
    const source = key()
    const next = apply(source, setAbsoluteRotation(source.id, input))
    expect(next.rotation).toBe(expected)
    expect(next.position).toBe(source.position)
    expect(next.shape).toBe(source.shape)
  })

  it('Standard to Standard preserves color and profileRow', () => {
    const source = key(); source.keycapStyle = { profile: 'DCS', profileRow: 5, color: '#123456' }
    expect(apply(source, setProfile(source.id, 'DSA')).keycapStyle)
      .toEqual({ profile: 'DSA', profileRow: 5, color: '#123456' })
  })

  it('Standard to JEWEL maps color to base, uses the built-in stone, and preserves row', () => {
    const source = key(); source.keycapStyle = { profile: 'DSA', profileRow: 4, color: '#123456' }
    expect(apply(source, setProfile(source.id, 'JEWEL')).keycapStyle)
      .toEqual({ profile: 'JEWEL', profileRow: 4, baseColor: '#123456', stoneColor: '#8A63A8' })
  })

  it('JEWEL to Standard maps base to color, removes stone, and preserves row', () => {
    const source = key(); source.keycapStyle = { profile: 'JEWEL', profileRow: 2.5, baseColor: 'red', stoneColor: '#ABCDEF' }
    expect(apply(source, setProfile(source.id, 'DCS')).keycapStyle)
      .toEqual({ profile: 'DCS', profileRow: 2.5, color: 'red' })
  })

  it('sets/unsets row without clamp and preserves unsupported/non-integer values', () => {
    const source = key()
    const set = apply(source, setProfileRow(source.id, 7.5))
    expect(set.keycapStyle.profileRow).toBe(7.5)
    expect(apply(set, setProfileRow(source.id, undefined)).keycapStyle).not.toHaveProperty('profileRow')
  })

  it('edits Standard and JEWEL colors independently without fallback writes', () => {
    const source = key()
    const standard = apply(source, setStandardColor(source.id, 'red'))
    expect(standard.keycapStyle).toEqual({ profile: 'DSA', color: 'red' })
    const jewel = apply(standard, setProfile(source.id, 'JEWEL'))
    const base = apply(jewel, setJewelColor(source.id, 'baseColor', 'bad base'))
    const stone = apply(base, setJewelColor(source.id, 'stoneColor', '#654321'))
    expect(stone.keycapStyle).toEqual({ profile: 'JEWEL', baseColor: 'bad base', stoneColor: '#654321' })
  })

  it.each([undefined, 'mx', 'choc-v1', 'choc-v2', 'alps', 'other'] as const)('sets Switch Mount %s', mount => {
    const next = apply(key(), setSwitchMount('key-17', mount))
    expect(next.switchMount).toBe(mount)
  })
})
