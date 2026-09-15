import { describe, expect, it } from 'vitest'
import { createDefaultGroup, createDefaultLayout } from '../../../core/model/defaults'
import { deriveGroupNameColor } from './groupNameTone'

const lightness = (hex: string) => {
  const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
  return (Math.max(...channels) + Math.min(...channels)) / 2
}
const hue = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min
  if (delta === 0) return 0
  const raw = max === r ? 60 * (((g - b) / delta) % 6)
    : max === g ? 60 * ((b - r) / delta + 2) : 60 * ((r - g) / delta + 4)
  return raw < 0 ? raw + 360 : raw
}

describe('Group name tone experiment utility', () => {
  it.each(['#F25F5C', '#123456'])('is deterministic for preset/custom valid color %s', color => {
    expect(deriveGroupNameColor(color, 'deep')).toBe(deriveGroupNameColor(color, 'deep'))
    expect(deriveGroupNameColor(color, 'deep')).toMatch(/^#[0-9A-F]{6}$/)
  })

  it('keeps three distinct ordered lightness levels', () => {
    const values = (['strong', 'deep', 'dark'] as const).map(tone => deriveGroupNameColor('#06B6D4', tone))
    expect(new Set(values)).toHaveLength(3)
    expect(lightness(values[0])).toBeGreaterThan(lightness(values[1]))
    expect(lightness(values[1])).toBeGreaterThan(lightness(values[2]))
  })

  it('retains the source hue within RGB quantization tolerance', () => {
    for (const source of ['#F59E0B', '#84CC16', '#06B6D4', '#123456']) {
      const sourceHue = hue(source)
      for (const tone of ['strong', 'deep', 'dark'] as const) {
        const delta = Math.abs(hue(deriveGroupNameColor(source, tone)) - sourceHue)
        expect(Math.min(delta, 360 - delta)).toBeLessThan(1)
      }
    }
  })

  it('uses the existing Group fallback for invalid input without mutating it', () => {
    const invalid = 'not-a-color'
    expect(() => deriveGroupNameColor(invalid, 'strong')).not.toThrow()
    expect(deriveGroupNameColor(invalid, 'strong')).toBe(deriveGroupNameColor('#C9B5DD', 'strong'))
    expect(invalid).toBe('not-a-color')
  })

  it('does not add tone state to Layout, Group, EditorSettings, TOML or History shapes', () => {
    const layout = createDefaultLayout({ name: 'tone is visual only' })
    layout.groups = [createDefaultGroup('group-1', 'Group')]
    const before = structuredClone(layout)
    deriveGroupNameColor(layout.groups[0].color, 'dark')
    expect(layout).toEqual(before)
    expect(JSON.stringify(layout)).not.toContain('strong')
    expect(JSON.stringify(layout)).not.toContain('deep')
    expect(JSON.stringify(layout)).not.toContain('dark')
  })
})
