export interface AccentCandidate {
  readonly id: 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g'
  readonly name: Readonly<{ en: string; ja: string }>
  readonly impression?: Readonly<{ en: string; ja: string }>
  readonly main: string
  readonly hover: string
  readonly active: string
  readonly soft: string
  readonly softHover: string
  readonly text: string
  readonly focus: string
}

/** Explicit comparison palettes. G matches the adopted global Studio accent; A–F are review alternatives. */
export const ACCENT_CANDIDATES: readonly AccentCandidate[] = [
  { id: 'a', name: { en: 'Current / Cool Deep', ja: '現行 / 青み・深め' }, main: '#67449A', hover: '#5A3B88', active: '#4E3079', soft: '#F1EBF7', softHover: '#E9DFF2', text: '#553279', focus: '#67449A' },
  { id: 'b', name: { en: 'Warm / Similar Depth', ja: '赤み寄り / 深さ維持' }, main: '#8E4585', hover: '#7D3B74', active: '#6C3165', soft: '#F7ECF4', softHover: '#F0E0EC', text: '#703369', focus: '#8E4585' },
  { id: 'c', name: { en: 'Softer / Lighter', ja: '柔らかめ / 明るめ' }, main: '#8062A2', hover: '#70558F', active: '#62497D', soft: '#F2EEF7', softHover: '#E9E2F1', text: '#5C427A', focus: '#8062A2' },
  { id: 'd', name: { en: 'Warm + Soft', ja: '赤み寄り + 柔らかめ' }, main: '#8F5E91', hover: '#7D507F', active: '#6D456F', soft: '#F6EFF6', softHover: '#EEE3EE', text: '#704B72', focus: '#8F5E91' },
  { id: 'e', name: { en: 'Bright Cool Vivid', ja: '明るめ・鮮やか / 青み' }, impression: { en: 'Cool berry · light and clear', ja: '青みのある軽いベリー' }, main: '#8C57C8', hover: '#7B49B4', active: '#6A3D9F', soft: '#F3EDFA', softHover: '#EADDF5', text: '#61377F', focus: '#8C57C8' },
  { id: 'f', name: { en: 'Bright Warm Vivid', ja: '明るめ・鮮やか / 赤み' }, impression: { en: 'Warm berry · gently vivid', ja: '赤みのある柔らかなベリー' }, main: '#9F56B8', hover: '#8C49A5', active: '#783D91', soft: '#F8EFF9', softHover: '#F0E1F3', text: '#713D7C', focus: '#9F56B8' },
  { id: 'g', name: { en: 'Berry Middle', ja: 'ベリー寄り / 中間' }, impression: { en: 'Balanced berry · soft vivid', ja: '青みと赤みの中庸' }, main: '#9958BD', hover: '#864AA9', active: '#744095', soft: '#F6EEF9', softHover: '#EDE0F4', text: '#693982', focus: '#9958BD' },
]

function luminance(hex: string) {
  const [red, green, blue] = [1, 3, 5].map(start => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/** WCAG relative luminance contrast for the explicit six-digit hex candidates. */
export function contrastRatio(first: string, second: string) {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}
