// Slices the Legend Fonts into woff2 files by Unicode range, so a page loads only the slices holding the
// characters it draws (unicode-range). Run with `npm run fonts:slice`; `npm run fonts:slice -- --check` only
// reports whether the files in the repository match what the script makes, without writing.
//
// Inputs: the unchanged source fonts in fonts-src/legend/, and the ranges of @fontsource/noto-sans-jp 400
// (the ranges Google Fonts uses for Japanese). Outputs:
// - public/fonts/legend/<font>/<range>.<hash>.woff2 and, next to them, the license files and a README that
//   says how the slices were made;
// - src/shared/legend-fonts/generated/<preset>.ts: each slice's URL and the characters it holds.
// The hash in a slice's name changes with its content, so a remade slice never reaches a browser or a cache
// under an old name.
//
// Characters a font maps to an empty glyph (no outline) are left out of the unicode-range values, so the
// browser draws them from the next font of the family list (Neutral, Noto Sans JP) instead of drawing nothing.
// The files themselves still hold them: their bytes, and so their names, do not change. A range holding only
// such characters gets no file, as no unicode-range would list it. Characters that are blank by design stay in
// the ranges (see keepsEmptyGlyph).
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as hb from 'harfbuzzjs'
import woff2 from 'wawoff2'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const check = process.argv.includes('--check')
const read = path => readFileSync(join(root, path))
const packageVersion = name => JSON.parse(read(`node_modules/${name}/package.json`)).version
const TOOLS = { harfbuzzjs: packageVersion('harfbuzzjs'), wawoff2: packageVersion('wawoff2') }
const FONTSOURCE = '@fontsource/noto-sans-jp'
const FONTSOURCE_VERSION = packageVersion(FONTSOURCE)

/** Presets sliced from their own font. The rest keep one whole file (see registry.ts). */
const SLICED = [
  { preset: 'modern', font: 'm-plus-1p-400', name: 'M PLUS 1p', licenses: ['m-plus-1p-OFL.txt'], license: 'SIL Open Font License 1.1' },
  { preset: 'kawaii', font: 'nikumaru-font-800', name: 'にくまるフォント (07NikumaruFont)',
    licenses: ['nikumaru-font-LICENSE_E.txt', 'nikumaru-font-LICENSE_J.txt', 'nikumaru-font-README_E.txt',
      'nikumaru-font-README_J.txt', 'nikumaru-font-ReadMe.txt', 'nikumaru-font-SOURCE.txt'], license: 'M+ FONTS license' },
  { preset: 'gothic', font: 'kurobara-cinderella-400', name: '黒薔薇シンデレラ (kurobara-cinderella)',
    licenses: ['kurobara-cinderella-SOURCE.txt'], license: 'MODI工場 terms for M+ FONTS derived fonts (see SOURCE)' },
  { preset: 'pixel', font: 'bestten-crt-700', name: 'BestTen CRT',
    licenses: ['bestten-crt-LICENSE_E.txt', 'bestten-crt-LICENSE_J.txt', 'bestten-crt-README_E.txt',
      'bestten-crt-README_J.txt', 'bestten-crt-ReadMe.txt', 'bestten-crt-SOURCE.txt'], license: 'M+ FONTS license' },
]
/** Neutral: the body text's @fontsource/noto-sans-jp 400 slices, and one slice of what they lack. */
const NEUTRAL = { preset: 'neutral', font: 'noto-sans-jp-400', name: 'Noto Sans JP', licenses: ['noto-sans-jp-OFL.txt'],
  license: 'SIL Open Font License 1.1 (Reserved Font Name: Source)' }
/** Presets kept whole: one unchanged file; its drawn characters are listed for its @font-face unicode-range. */
const WHOLE = [
  { preset: 'starlight', font: 'hakkou-mincho-600' },
  { preset: 'electric', font: '851-gochikakutto-400' },
]

// harfbuzz subset flags and sets (hb-subset.h).
// Hinting stays: Windows rasterizes hinted TrueType glyphs by their instructions, so removing them changes pixels.
const NAME_LEGACY = 0x8, NOTDEF_OUTLINE = 0x40
const SETS_NAME_ID = 4, SETS_NAME_LANG_ID = 5
const subsetter = (await WebAssembly.instantiate(read('node_modules/harfbuzzjs/dist/harfbuzz-subset.wasm'))).instance.exports
subsetter._initialize?.()

const toArrayBuffer = bytes => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
const unicodesOf = ttf => new Set(new hb.Face(new hb.Blob(toArrayBuffer(ttf))).collectUnicodes())

/** A TrueType/OpenType font holding only `codepoints`, keeping its hinting and every name record. */
function subset(ttf, codepoints) {
  const heap = () => new Uint8Array(subsetter.memory.buffer)
  const pointer = subsetter.malloc(ttf.byteLength)
  heap().set(ttf, pointer)
  const blob = subsetter.hb_blob_create(pointer, ttf.byteLength, 2, 0, 0)
  const face = subsetter.hb_face_create(blob, 0)
  subsetter.hb_blob_destroy(blob)
  const input = subsetter.hb_subset_input_create_or_fail()
  const unicodes = subsetter.hb_subset_input_unicode_set(input)
  for (const codepoint of codepoints) subsetter.hb_set_add(unicodes, codepoint)
  subsetter.hb_subset_input_set_flags(input, NAME_LEGACY | NOTDEF_OUTLINE)
  // Every name record in every language: the copyright, license and other notices stay in each slice.
  // (Each set starts with harfbuzz's defaults; emptied and inverted, it holds everything.)
  for (const set of [SETS_NAME_ID, SETS_NAME_LANG_ID]) {
    const names = subsetter.hb_subset_input_set(input, set)
    subsetter.hb_set_clear(names)
    subsetter.hb_set_invert(names)
  }
  const result = subsetter.hb_subset_or_fail(face, input)
  subsetter.hb_subset_input_destroy(input)
  if (!result) throw new Error('harfbuzz could not subset the font')
  const out = subsetter.hb_face_reference_blob(result)
  const offset = subsetter.hb_blob_get_data(out, 0)
  const bytes = heap().slice(offset, offset + subsetter.hb_blob_get_length(out))
  subsetter.hb_blob_destroy(out)
  subsetter.hb_face_destroy(result)
  subsetter.hb_face_destroy(face)
  subsetter.free(pointer)
  return bytes
}

/**
 * Characters drawn blank on purpose: an empty glyph is right for them, and another font would change the width
 * or the baseline (spaces), or still draw nothing or a box. Unicode White_Space (U+0020 and U+3000 among them),
 * Default_Ignorable_Code_Point (zero width characters, variation selectors, Hangul fillers), control characters,
 * and the Braille blank U+2800.
 */
const keepsEmptyGlyph = codepoint => {
  const character = String.fromCodePoint(codepoint)
  return /\p{White_Space}|\p{Default_Ignorable_Code_Point}|\p{gc=Cc}/u.test(character) || codepoint === 0x2800
}

/** The characters of `ttf` whose glyph has no outline and that are not blank by design (keepsEmptyGlyph). */
function emptyGlyphCodepoints(ttf) {
  const face = new hb.Face(new hb.Blob(toArrayBuffer(ttf)))
  const font = new hb.Font(face)
  const empty = new Set()
  let kept = 0
  for (const codepoint of face.collectUnicodes()) {
    if (font.glyphToPath(font.nominalGlyph(codepoint)) !== '') continue
    if (keepsEmptyGlyph(codepoint)) kept++
    else empty.add(codepoint)
  }
  font.destroy?.(); face.destroy?.()
  return { empty, kept }
}
const drawn = (codepoints, empty) => [...codepoints].filter(codepoint => !empty.has(codepoint))

/** U+20-7e,U+a0 style, ascending. */
function unicodeRange(codepoints) {
  const sorted = [...codepoints].sort((a, b) => a - b)
  const parts = []
  for (let index = 0; index < sorted.length;) {
    let end = index
    while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end++
    const [start, last] = [sorted[index].toString(16), sorted[end].toString(16)]
    parts.push(start === last ? `U+${start}` : `U+${start}-${last}`)
    index = end + 1
  }
  return parts.join(',')
}
function parseUnicodeRange(value) {
  const codepoints = new Set()
  for (const part of value.split(',')) {
    const [start, end = start] = part.trim().slice(2).split('-').map(hex => parseInt(hex, 16))
    for (let codepoint = start; codepoint <= end; codepoint++) codepoints.add(codepoint)
  }
  return codepoints
}

// The ranges in @fontsource/noto-sans-jp's order: [0] … [119], cyrillic, vietnamese, latin-ext, latin.
const RANGES = Object.entries(JSON.parse(read(`node_modules/${FONTSOURCE}/unicode.json`)))
  .map(([key, value]) => ({ name: key.replace(/^\[(\d+)\]$/, '$1'), codepoints: parseUnicodeRange(value) }))

const written = new Map()
const write = (path, data) => written.set(path, typeof data === 'string' ? Buffer.from(data) : Buffer.from(data))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')

/**
 * Slices `codepoints` of `ttf` into one woff2 per range, plus `rest` for what no range holds. A range whose
 * characters are all in `empty` gets no file: the app would never load it. Returns the files and how many
 * ranges were left without one.
 */
async function sliceFont(ttf, codepoints, folder, empty) {
  const files = []
  let skipped = 0
  const left = new Set(codepoints)
  // Some ranges overlap (ASCII is in latin and in [118]/[119]): a character goes to the last range that holds
  // it, as CSS draws it from the last of the matching @font-face rules.
  const groups = [...RANGES].reverse().map(range => {
    const held = [...range.codepoints].filter(codepoint => left.has(codepoint))
    for (const codepoint of held) left.delete(codepoint)
    return { name: range.name, codepoints: held }
  }).reverse()
  groups.push({ name: 'rest', codepoints: [...left] })
  for (const group of groups) {
    if (group.codepoints.length === 0) continue
    if (drawn(group.codepoints, empty).length === 0) { skipped++; continue }
    const sliced = subset(ttf, group.codepoints)
    const held = unicodesOf(sliced)
    for (const codepoint of group.codepoints) if (!held.has(codepoint)) throw new Error(`${folder}/${group.name} lost U+${codepoint.toString(16)}`)
    const bytes = await woff2.compress(sliced)
    const file = `${group.name}.${hash(bytes).slice(0, 10)}.woff2`
    write(`public/fonts/legend/${folder}/${file}`, bytes)
    files.push({ file, codepoints: group.codepoints })
  }
  return { files, skipped }
}

const sourceTtf = async font => woff2.decompress(read(`fonts-src/legend/${font}.woff2`))

function emptyGlyphNote(empty, skipped) {
  const lines = empty === 0
    ? ['- Characters with an empty glyph: none to leave out in this font.']
    : [`- Characters with an empty glyph: ${empty} characters of the font, apart from those`,
      '  blank by design (below), have a glyph with no outline. The files still hold them',
      '  unchanged, but they are left out of the unicode-range lists in the app, so a browser',
      '  draws them with Noto Sans JP instead of drawing nothing.',
      ...(skipped ? [`  ${skipped} of the ranges hold only such characters: no file is made for them.`] : [])]
  return [...lines,
    '  Characters blank by design stay in the lists even with an empty glyph: Unicode',
    '  White_Space (the space among them), Default_Ignorable_Code_Point, control characters',
    '  and the Braille blank U+2800.'].join('\n')
}

function readme(font, sliceCount, extra = '', empty = 0, skipped = 0) {
  const source = read(`fonts-src/legend/${font.font}.woff2`)
  return `${font.name}: slices made by Keyboard Layout Playground
${'='.repeat(60)}

These woff2 files are a modified version of ${font.name}: the font is split into
${sliceCount} files by Unicode range (subsetting), so that a web page loads only the files
holding the characters it shows. Nothing else in the design was changed.

Changes made to the original font
- Split by Unicode range: the ranges of @fontsource/noto-sans-jp ${FONTSOURCE_VERSION}, plus one
  file ("rest") for the characters no range holds.${extra}
${emptyGlyphNote(empty, skipped)}
- Glyph outlines, hinting and default OpenType layout features kept as they are.
  Every name record (copyright, license, version) is kept unchanged.
- Converted to WOFF2.

Original font
- File: fonts-src/legend/${font.font}.woff2 (in the repository; not served)
- SHA-256: ${hash(source)}

License
- ${font.license}. The license and source files are next to these slices:
${font.licenses.map(name => `  ${name}`).join('\n')}
- The same terms apply to these modified files.

How to make the files again
  npm ci
  npm run fonts:slice
Tools: harfbuzzjs ${TOOLS.harfbuzzjs} (hb-subset), wawoff2 ${TOOLS.wawoff2}. With the same tools and
sources the files come out byte for byte the same; \`npm run fonts:slice -- --check\` tells.
`
}

function moduleSource(preset, body) {
  return `// Generated by \`npm run fonts:slice\` (scripts/legend-fonts/slice.mjs). Do not edit.
import type { LegendFontSliceSet } from '../slices'
${body.imports ?? ''}
const base = import.meta.env.BASE_URL + 'fonts/legend/'

const set: LegendFontSliceSet = {
  preset: '${preset}',
${body.fields}
}
export default set
`
}

const generated = (preset, body) => write(`src/shared/legend-fonts/generated/${preset}.ts`, moduleSource(preset, body))
const fileList = files => files.filter(entry => entry.codepoints.length).map(entry => `    { url: ${entry.url}, unicodeRange: '${unicodeRange(entry.codepoints)}' },`).join('\n')

function copyLicenses(font) {
  for (const name of font.licenses) write(`public/fonts/legend/${font.font}/${name}`, read(`fonts-src/legend/licenses/${name}`))
}

// Sliced presets.
for (const font of SLICED) {
  const ttf = await sourceTtf(font.font)
  const { empty, kept } = emptyGlyphCodepoints(ttf)
  const { files, skipped } = await sliceFont(ttf, unicodesOf(ttf), font.font, empty)
  copyLicenses(font)
  write(`public/fonts/legend/${font.font}/README.txt`, readme(font, files.length, '', empty.size, skipped))
  generated(font.preset, { fields: `  delivery: 'slices',\n  files: [\n${fileList(files.map(entry => ({ codepoints: drawn(entry.codepoints, empty), url: `base + '${font.font}/${entry.file}'` })))}\n  ],` })
  console.log(`${font.preset}: ${files.length} slices (${skipped} ranges of empty glyphs only, not made), ${empty.size} empty glyphs left out, ${kept} blank by design kept`)
}

// Neutral: the @fontsource 400 files, and one slice for the characters they lack.
{
  const ttf = await sourceTtf(NEUTRAL.font)
  const source = unicodesOf(ttf)
  const shared = []
  const covered = new Set()
  for (const range of RANGES) {
    const path = `node_modules/${FONTSOURCE}/files/noto-sans-jp-${range.name}-400-normal.woff2`
    // Each file under the range @fontsource declares for it, as the body text's faces: the files also hold a
    // few characters outside it (the space, quotes), which the range does not claim.
    const held = unicodesOf(await woff2.decompress(read(path)))
    const declared = [...range.codepoints].filter(codepoint => held.has(codepoint))
    shared.push({ range: range.name, codepoints: [...range.codepoints] })
    for (const codepoint of declared) covered.add(codepoint)
  }
  const missing = [...source].filter(codepoint => !covered.has(codepoint))
  // Neutral is the fallback of the other presets; it has no empty glyphs to leave out (checked here).
  const { empty: neutralEmpty, kept: neutralKept } = emptyGlyphCodepoints(ttf)
  if (neutralEmpty.size) throw new Error(`neutral: ${neutralEmpty.size} empty glyphs; Neutral has no font to fall back to`)
  const extraTtf = subset(ttf, missing)
  const extraBytes = await woff2.compress(extraTtf)
  const extraFile = `extra.${hash(extraBytes).slice(0, 10)}.woff2`
  write(`public/fonts/legend/${NEUTRAL.font}/${extraFile}`, extraBytes)
  copyLicenses(NEUTRAL)
  write(`public/fonts/legend/${NEUTRAL.font}/README.txt`, readme(NEUTRAL, 1, `
- Only one file is kept here: "extra", the ${missing.length} characters of the original that
  @fontsource/noto-sans-jp ${FONTSOURCE_VERSION} 400 does not have. For all other characters the
  app uses the @fontsource files themselves, whose glyphs and widths match the original.`, 0))
  const imports = shared.map((entry, index) =>
    `import u${index} from '${FONTSOURCE}/files/noto-sans-jp-${entry.range}-400-normal.woff2?url'`).join('\n')
  generated('neutral', {
    imports: imports + '\n',
    fields: `  delivery: 'slices',\n  /** The @fontsource/noto-sans-jp version whose 400 files Neutral uses; checked by a test. */\n  fontsourceVersion: '${FONTSOURCE_VERSION}',\n  files: [\n${fileList([
      ...shared.map((entry, index) => ({ url: `u${index}`, codepoints: entry.codepoints })),
      { url: `base + '${NEUTRAL.font}/${extraFile}'`, codepoints: missing },
    ])}\n  ],`,
  })
  console.log(`neutral: ${shared.length} shared files, extra ${missing.length} characters, 0 empty glyphs left out, ${neutralKept} blank by design kept`)
}

// Whole presets: their characters only.
for (const font of WHOLE) {
  const path = `public/fonts/legend/${font.font}.woff2`
  const ttf = await woff2.decompress(read(path))
  const { empty, kept } = emptyGlyphCodepoints(ttf)
  const codepoints = drawn(unicodesOf(ttf), empty)
  generated(font.preset, { fields: `  delivery: 'whole',\n  files: [\n${fileList([{ url: `base + '${font.font}.woff2'`, codepoints }])}\n  ],` })
  console.log(`${font.preset}: whole, ${empty.size} empty glyphs left out, ${kept} blank by design kept`)
}

// Write, or with --check compare. Slices of a font that are no longer made are removed.
let different = 0
const folders = [...SLICED, NEUTRAL].map(font => `public/fonts/legend/${font.font}`)
for (const folder of folders) {
  if (!existsSync(join(root, folder))) continue
  for (const name of readdirSync(join(root, folder))) {
    const path = `${folder}/${name}`
    if (written.has(path)) continue
    different++
    console.log(check ? `stale: ${path}` : `removed: ${path}`)
    if (!check) rmSync(join(root, path))
  }
}
for (const [path, bytes] of written) {
  const full = join(root, path)
  const same = existsSync(full) && Buffer.compare(readFileSync(full), bytes) === 0
  if (same) continue
  different++
  if (check) { console.log(`differs: ${path}`); continue }
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, bytes)
}
console.log(check ? (different ? `${different} files differ` : 'all files match') : `${written.size} files, ${different} changed`)
if (check && different) process.exitCode = 1
