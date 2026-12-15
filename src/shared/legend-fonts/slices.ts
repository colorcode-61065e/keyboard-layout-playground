import { LEGEND_FONT_PRESETS } from './registry'
import type { LegendFontPreset, LegendFontPresetId } from './registry'

/** One woff2 file of a Legend Font and the characters it holds (a CSS unicode-range value). */
export interface LegendFontSliceFile {
  readonly url: string
  readonly unicodeRange: string
}

/**
 * The files of one preset, made by `npm run fonts:slice` (src/shared/legend-fonts/generated/). A sliced preset
 * has one file per Unicode range; a whole preset has its single file. Each file is listed with the characters it
 * draws: characters the font maps to an empty glyph are left out (unless blank by design, such as spaces), so
 * that they are drawn by the next font of the family list.
 */
export interface LegendFontSliceSet {
  readonly preset: LegendFontPresetId
  readonly delivery: 'slices' | 'whole'
  /** Neutral only: the @fontsource/noto-sans-jp version whose 400 files it uses. */
  readonly fontsourceVersion?: string
  readonly files: readonly LegendFontSliceFile[]
}

const SETS: Partial<Record<LegendFontPresetId, () => Promise<{ default: LegendFontSliceSet }>>> = {
  neutral: () => import('./generated/neutral'),
  modern: () => import('./generated/modern'),
  kawaii: () => import('./generated/kawaii'),
  gothic: () => import('./generated/gothic'),
  pixel: () => import('./generated/pixel'),
  starlight: () => import('./generated/starlight'),
  electric: () => import('./generated/electric'),
}

/** Presets drawn from slices; Starlight and Electric keep one whole file, Neo Retro its rule in LEGEND_FONT_FACE_CSS. */
export const SLICED_LEGEND_FONT_PRESETS: readonly LegendFontPresetId[] = LEGEND_FONT_PRESETS
  .filter(preset => preset.delivery === 'slices').map(preset => preset.id)

/** Whether a preset has a generated file list: all but Neo Retro. */
export const hasLegendFontFileList = (id: LegendFontPresetId) => SETS[id] !== undefined

/** The files of a preset, from its own code chunk; none for Neo Retro, which is not sliced or listed. */
export async function legendFontSliceSet(id: LegendFontPresetId): Promise<LegendFontSliceSet | undefined> {
  const load = SETS[id]
  return load ? (await load()).default : undefined
}

export type CodepointRanges = readonly (readonly [number, number])[]

/** "U+20-7e,U+a0" → [[0x20, 0x7e], [0xa0, 0xa0]], ascending. */
export function parseUnicodeRange(value: string): CodepointRanges {
  return value.split(',').map(part => {
    const [start, end = start] = part.trim().replace(/^U\+/i, '').split('-').map(hex => parseInt(hex, 16))
    return [start, end] as const
  }).sort((a, b) => a[0] - b[0])
}

export function rangesHave(ranges: CodepointRanges, codepoint: number): boolean {
  let low = 0, high = ranges.length - 1
  while (low <= high) {
    const middle = (low + high) >> 1
    const [start, end] = ranges[middle]
    if (codepoint < start) high = middle - 1
    else if (codepoint > end) low = middle + 1
    else return true
  }
  return false
}

const parsed = new WeakMap<LegendFontSliceFile, CodepointRanges>()
const rangesOf = (file: LegendFontSliceFile) => {
  let ranges = parsed.get(file)
  if (!ranges) parsed.set(file, ranges = parseUnicodeRange(file.unicodeRange))
  return ranges
}

/** The characters of `text`, once each, as code points; spaces and line breaks included. */
export function codepointsOf(text: string): number[] {
  return [...new Set(Array.from(text, character => character.codePointAt(0)!))]
}

/**
 * The files of `set` that hold any of `codepoints`, in the set's order; the code points each of them draws; and the
 * code points none of them holds (left to the next font of the family list).
 */
export function legendFontFilesFor(set: LegendFontSliceSet, codepoints: readonly number[]): {
  readonly files: readonly LegendFontSliceFile[]
  readonly drawn: ReadonlyMap<LegendFontSliceFile, readonly number[]>
  readonly missing: readonly number[]
} {
  const drawn = new Map<LegendFontSliceFile, number[]>()
  const missing: number[] = []
  for (const codepoint of codepoints) {
    // Where ranges overlap, CSS draws from the last matching @font-face rule.
    const file = set.files.findLast(item => rangesHave(rangesOf(item), codepoint))
    if (file) drawn.set(file, [...drawn.get(file) ?? [], codepoint])
    else missing.push(codepoint)
  }
  return { files: set.files.filter(file => drawn.has(file)), drawn, missing }
}

/** [0x41, 0x20, 0x42] → "U+20,U+41-42": a unicode-range value of exactly these code points. */
export function formatUnicodeRange(codepoints: readonly number[]): string {
  const sorted = [...new Set(codepoints)].sort((a, b) => a - b)
  const parts: string[] = []
  for (let index = 0; index < sorted.length;) {
    let end = index
    while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end++
    const [start, last] = [sorted[index].toString(16), sorted[end].toString(16)]
    parts.push(start === last ? `U+${start}` : `U+${start}-${last}`)
    index = end + 1
  }
  return parts.join(',')
}

/**
 * The @font-face rules of a preset's files: one per file, under the preset's App-only family name, with the
 * characters the file draws as its unicode-range, so the browser loads only the files holding characters it draws
 * and draws the characters left out with the next font of the family list.
 */
export function legendFontFaceCss(preset: LegendFontPreset, files: readonly LegendFontSliceFile[],
  options: { readonly fontDisplay?: 'swap' | 'block' } = {}): string {
  const display = options.fontDisplay ?? 'swap'
  return files.map(file => '@font-face{font-family:"' + preset.cssFamily + '";src:url("' + file.url +
    '") format("woff2");font-weight:' + preset.fontWeight + ';font-style:normal;font-display:' + display +
    ';unicode-range:' + file.unicodeRange + ';}').join('\n')
}

const injected = new Map<LegendFontPresetId, Promise<void>>()

/**
 * Adds the @font-face rules of a preset with a file list (all but Neo Retro) to the page, once. Neutral's are
 * added after the first paint, with the body's Japanese text faces (main.tsx); another preset's when it is chosen
 * or opened with. The file list comes from the preset's own code chunk, so the main code carries none of it.
 */
export function loadLegendFontFaces(preset: LegendFontPreset): Promise<void> {
  if (!hasLegendFontFileList(preset.id) || typeof document === 'undefined') return Promise.resolve()
  let loading = injected.get(preset.id)
  if (!loading) {
    loading = legendFontSliceSet(preset.id).then(set => {
      if (!set) return
      const style = document.createElement('style')
      style.dataset.legendFontFaces = preset.id
      style.textContent = legendFontFaceCss(preset, set.files)
      document.head.append(style)
    })
    loading.catch(() => injected.delete(preset.id))
    injected.set(preset.id, loading)
  }
  return loading
}
