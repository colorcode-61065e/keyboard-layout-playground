import { describe, expect, it } from 'vitest'
import { DEEP_GROUP_TEXT_TONE, deriveGroupTextColor, PRODUCTION_GROUP_TEXT_TONE,
  resolveGroupTextColor } from './groupTextColor'

describe('production Group Text Color', () => {
  it('fixes production to the selected Deep definition', () => {
    expect(PRODUCTION_GROUP_TEXT_TONE).toBe('deep')
    expect(DEEP_GROUP_TEXT_TONE).toEqual({ saturationFloor: .78, lightness: .29 })
    expect(resolveGroupTextColor('#EAB308').value).toBe('#8F6D05')
    expect(resolveGroupTextColor('#EAB308').value).toBe(deriveGroupTextColor('#EAB308', 'deep'))
    expect(resolveGroupTextColor('#EAB308').value).not.toBe(deriveGroupTextColor('#EAB308', 'strong'))
    expect(resolveGroupTextColor('#EAB308').value).not.toBe(deriveGroupTextColor('#EAB308', 'dark'))
  })

  it('supports arbitrary valid colors and safely derives from the existing invalid-color fallback', () => {
    expect(resolveGroupTextColor('#123456')).toEqual({ value: '#104A84', usedFallback: false })
    expect(resolveGroupTextColor('invalid')).toEqual({ value: '#4A1084', usedFallback: true })
  })
})
