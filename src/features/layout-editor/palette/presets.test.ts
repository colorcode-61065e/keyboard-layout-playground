import { describe, expect, it } from 'vitest'
import { createKeyFromPalettePreset, KEY_PALETTE_PRESETS } from './presets'

const preset = (id: string) => KEY_PALETTE_PRESETS.find(value => value.id === id)!

describe('Key Palette presets', () => {
  it.each([
    ['16mm-square', .84, '16mm'],
    ['17mm-square', .89, '17mm'],
  ] as const)('$0 is a square representative preset with its pitch label', (id, size, pitch) => {
    const value = preset(id)
    expect(value.shape.primary).toEqual({ width: size, height: size })
    expect(value.label).toContain(pitch)
    expect(value.shape.stepped).toBe(false)
  })

  it.each(['16mm-square', '17mm-square'])('%s uses the shared UI factory defaults', id => {
    const key = createKeyFromPalettePreset(preset(id), 'new-key', { x: 2, y: -3 })
    expect(key.keycapStyle).toEqual({ profile: 'LAK', color: '#F5F3ED' })
    expect(key.switchMount).toBe('choc-v2')
    expect(key.rotation).toBe(0)
  })

  it('keeps every ordinary preset at 1u height and the specified width', () => {
    const expected = new Map([
      ['1u', 1], ['1.25u', 1.25], ['1.5u', 1.5], ['1.75u', 1.75], ['2u', 2],
      ['2.25u', 2.25], ['2.75u', 2.75], ['6.25u', 6.25], ['7u', 7],
    ])
    for (const [id, width] of expected) expect(preset(id).shape.primary).toEqual({ width, height: 1 })
  })

  it('provides the complete ordered base set including canonical ISO Enter', () => {
    expect(KEY_PALETTE_PRESETS.map(value => value.id)).toEqual([
      '16mm-square', '17mm-square', '1u', '1.25u', '1.5u', '1.75u', '2u', '2.25u', '2.75u', '6.25u', '7u', 'iso-enter',
    ])
    expect(preset('iso-enter').shape).toEqual({ primary: { width: 1.25, height: 2 },
      secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped: false })
  })
})
