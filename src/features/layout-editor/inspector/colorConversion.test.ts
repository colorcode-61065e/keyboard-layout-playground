import { expect, it } from 'vitest'
import { hexToRgb, hsvToHex, hsvToRgb, rgbToHex, rgbToHsv } from './colorConversion'

it.each(['#000000', '#FFFFFF', '#FF0000', '#00FF00', '#0000FF', '#9958BD'])('round trips %s through RGB and HSV', hex => {
  const rgb = hexToRgb(hex)
  expect(rgb).toBeDefined()
  expect(rgbToHex(rgb!)).toBe(hex)
  expect(hsvToHex(rgbToHsv(rgb!))).toBe(hex)
})

it('rejects alpha and short hex and clamps rounded RGB channels', () => {
  expect(hexToRgb('#1234')).toBeUndefined()
  expect(hexToRgb('#12345678')).toBeUndefined()
  expect(rgbToHex({ r: -1, g: 127.7, b: 300 })).toBe('#0080FF')
})

it('handles hue boundary and achromatic colors', () => {
  expect(hsvToHex({ h: 0, s: 100, v: 100 })).toBe('#FF0000')
  expect(hsvToHex({ h: 120, s: 100, v: 100 })).toBe('#00FF00')
  expect(hsvToHex({ h: 240, s: 100, v: 100 })).toBe('#0000FF')
  expect(hsvToRgb({ h: 360, s: 100, v: 100 })).toEqual({ r: 255, g: 0, b: 0 })
  expect(hsvToHex({ h: 278, s: 0, v: 100 })).toBe('#FFFFFF')
  expect(hsvToHex({ h: 278, s: 100, v: 0 })).toBe('#000000')
  expect(rgbToHsv({ r: 128, g: 128, b: 128 }).s).toBe(0)
})
