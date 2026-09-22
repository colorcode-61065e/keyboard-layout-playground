export interface RgbColor { r: number; g: number; b: number }
export interface HsvColor { h: number; s: number; v: number }

const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value)))
const percent = (value: number) => Math.max(0, Math.min(100, value))

export function hexToRgb(hex: string): RgbColor | undefined {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) return undefined
  return { r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16) }
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  return `#${[r, g, b].map(value => byte(value).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}

export function rgbToHsv({ r, g, b }: RgbColor): HsvColor {
  const channels = [r, g, b].map(value => byte(value) / 255)
  const [red, green, blue] = channels
  const maximum = Math.max(...channels), minimum = Math.min(...channels), delta = maximum - minimum
  let hue = 0
  if (delta > 0) {
    if (maximum === red) hue = ((green - blue) / delta) % 6
    else if (maximum === green) hue = (blue - red) / delta + 2
    else hue = (red - green) / delta + 4
    hue = (hue * 60 + 360) % 360
  }
  return { h: hue, s: maximum === 0 ? 0 : delta / maximum * 100, v: maximum * 100 }
}

export function hsvToRgb({ h, s, v }: HsvColor): RgbColor {
  const hue = ((h % 360) + 360) % 360
  const saturation = percent(s) / 100, value = percent(v) / 100
  const chroma = value * saturation
  const x = chroma * (1 - Math.abs((hue / 60) % 2 - 1))
  const match = value - chroma
  const sector = Math.floor(hue / 60)
  const [red, green, blue] = ([[chroma, x, 0], [x, chroma, 0], [0, chroma, x], [0, x, chroma], [x, 0, chroma], [chroma, 0, x]] as const)[sector]
  return { r: byte((red + match) * 255), g: byte((green + match) * 255), b: byte((blue + match) * 255) }
}

export const hsvToHex = (hsv: HsvColor) => rgbToHex(hsvToRgb(hsv))
