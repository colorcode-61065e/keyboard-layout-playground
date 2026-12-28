import { describe, expect, it } from 'vitest'
import { uToMm } from '../../../core/units/measurement'
import { createKeyFromPalettePreset, KEY_PALETTE_PRESETS } from './presets'

const preset = (id: string) => KEY_PALETTE_PRESETS.find(value => value.id === id)!

describe('Key Palette presets', () => {
  it.each([
    ['16mm-square', .84, '16mm'],
    ['17mm-square', .8924, '17mm'],
  ] as const)('$0 is a square representative preset with its pitch label', (id, size, pitch) => {
    const value = preset(id)
    expect(value.shape.primary).toEqual({ width: size, height: size })
    expect(value.label).toContain(pitch)
    expect(value.shape.stepped).toBe(false)
  })

  it('makes keys as wide as their pitch, within 0.03mm over ten of them', () => {
    for (const [id, mm] of [['16mm-square', 16], ['17mm-square', 17]] as const) {
      expect(Math.abs(uToMm(preset(id).shape.primary.width * 10) - mm * 10), id).toBeLessThan(.03)
    }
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
      '1u', '16mm-square', '17mm-square', '1.25u', '1.5u', '1.75u', '2u', '2.25u', '2.75u', '6.25u', '7u', 'iso-enter',
    ])
    expect(preset('iso-enter').shape).toEqual({ primary: { width: 1.25, height: 2 },
      secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped: false })
  })
})

// Phase 11E creation contract: every preset delegates defaults to the shared GUI factory.
describe('Palette creation boundaries', () => {
  it('keeps all twelve labels in the required order', () => {
    expect(KEY_PALETTE_PRESETS.map(value => value.label)).toEqual([
      '1.00u', '0.84u (16mm)', '0.89u (17mm)', '1.25u', '1.50u', '1.75u',
      '2.00u', '2.25u', '2.75u', '6.25u', '7.00u', 'ISO Enter',
    ])
  })
  it.each(KEY_PALETTE_PRESETS)('$label keeps creation defaults, empty Legend and no inherited memberships/source', value => {
    const key = createKeyFromPalettePreset(value, 'key-1', { x: -2.137, y: .007 })
    expect(key.legend).toEqual({ text: {}, colors: {}, sizes: {}, defaultSize: 5 })
    expect(key.keycapStyle.profile).toBe(value.shape.primary.width < 1 ? 'LAK' : 'DSA')
    expect(key.switchMount).toBe(value.shape.primary.width < 1 ? 'choc-v2' : 'mx')
    expect(key.position).toEqual({ x: -2.137, y: .007 })
    expect(key.rotation).toBe(0)
    expect(key.tagIds).toEqual([])
    expect(key.groupId).toBeUndefined()
    expect(key.kleRoundTrip).toBeUndefined()
    expect(key.kleSemantic).toBeUndefined()
    expect(key).not.toHaveProperty('presetId')
    expect(key.shape).toEqual(value.shape)
  })
  it('does not share mutable geometry with the preset or another new Key', () => {
    const first = createKeyFromPalettePreset(preset('iso-enter'), 'key-1', { x: 0, y: 0 })
    const second = createKeyFromPalettePreset(preset('iso-enter'), 'key-2', { x: 0, y: 0 })
    first.shape.primary.width = 9
    first.shape.secondary!.offsetX = 4
    first.legend.text.center = 'Edited'
    expect(second.shape).toEqual(preset('iso-enter').shape)
    expect(second.legend.text).toEqual({})
  })
})
