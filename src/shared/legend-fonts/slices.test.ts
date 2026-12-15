// @vitest-environment jsdom
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { LEGEND_FONT_PRESETS, resolveLegendFontPreset } from './registry'
import type { LegendFontPresetId } from './registry'
import { codepointsOf, legendFontFaceCss, legendFontFilesFor, legendFontSliceSet, loadLegendFontFaces,
  formatUnicodeRange, parseUnicodeRange, rangesHave, SLICED_LEGEND_FONT_PRESETS } from './slices'
import type { LegendFontSliceSet } from './slices'

const preset = (id: LegendFontPresetId) => LEGEND_FONT_PRESETS.find(item => item.id === id)!
const set = async (id: LegendFontPresetId) => (await legendFontSliceSet(id))!
const publicFile = (url: string) => 'public' + url

describe('the generated slices', () => {
  it.each(['modern', 'kawaii', 'gothic', 'starlight', 'pixel', 'electric'] as const)('%s: files that exist, named by their content, holding disjoint characters', async id => {
    const slices = await set(id)
    expect(slices.delivery).toBe('slices')
    expect(slices.files.length).toBeGreaterThan(100)
    const seen = new Set<number>()
    for (const file of slices.files) {
      expect(existsSync(publicFile(file.url)), file.url).toBe(true)
      // The name carries the start of the content's SHA-256: a remade slice never keeps an old name.
      const hash = file.url.match(/\.([0-9a-f]{10})\.woff2$/)![1]
      expect(createHash('sha256').update(readFileSync(publicFile(file.url))).digest('hex').startsWith(hash), file.url).toBe(true)
      for (const [start, end] of parseUnicodeRange(file.unicodeRange)) for (let codepoint = start; codepoint <= end; codepoint++) {
        expect(seen.has(codepoint)).toBe(false)
        seen.add(codepoint)
      }
    }
  })

  it.each(['neutral', 'modern', 'kawaii', 'gothic', 'starlight', 'pixel', 'electric'] as const)('%s: makes no file that the list leaves out, such as one of empty glyphs only', async id => {
    const slices = await set(id)
    const own = slices.files.filter(file => file.url.startsWith('/fonts/legend/'))
    const folder = own[0].url.replace(/[^/]+$/, '')
    const made = readdirSync(publicFile(folder)).filter(name => name.endsWith('.woff2')).sort()
    expect(made).toEqual(own.map(file => file.url.slice(folder.length)).sort())
    for (const file of slices.files) expect(file.unicodeRange, file.url).toMatch(/^U\+/)
  })

  it('serves the license files and the README next to each sliced font', async () => {
    for (const id of ['neutral', 'modern', 'kawaii', 'gothic', 'starlight', 'pixel', 'electric'] as const) {
      const folder = (await set(id)).files.at(-1)!.url.replace(/[^/]+$/, '')
      expect(existsSync(publicFile(folder + 'README.txt')), id).toBe(true)
      const readme = readFileSync(publicFile(folder + 'README.txt'), 'utf8')
      for (const name of readme.match(/^ {2}\S+\.txt$/gm)!.map(line => line.trim())) expect(existsSync(publicFile(folder + name)), name).toBe(true)
    }
  })

  it('draws Neutral from the body text\'s @fontsource 400 files of the installed version, plus one file of what they lack', async () => {
    const neutral = await set('neutral')
    const installed = JSON.parse(readFileSync('node_modules/@fontsource/noto-sans-jp/package.json', 'utf8')).version
    expect(neutral.fontsourceVersion).toBe(installed)
    const shared = neutral.files.filter(file => file.url.includes('noto-sans-jp-') && file.url.includes('-400-normal'))
    expect(shared).toHaveLength(124)
    const extra = neutral.files.filter(file => file.url.includes('/extra.'))
    expect(extra).toHaveLength(1)
    expect(existsSync(publicFile(extra[0].url))).toBe(true)
    // What @fontsource lacks: Greek, Roman numerals and two rare kanji.
    const extraRanges = parseUnicodeRange(extra[0].unicodeRange)
    for (const character of 'ΑΩαωⅠⅫⅰⅻ𰻞𱁬') expect(rangesHave(extraRanges, character.codePointAt(0)!), character).toBe(true)
    // Keycap symbols are in the shared files.
    expect(legendFontFilesFor(neutral, codepointsOf('☆♡←↑→↓英数かなEsc')).missing).toEqual([])
  })

  it.each([
    ['kawaii', '鷗'], ['gothic', '鷗'], ['pixel', '鷗⇧'], ['electric', '♡⇧'],
  ] as const)('%s: leaves the characters it draws empty (%s) to Neutral, which draws them', async (id, empty) => {
    const own = await set(id)
    expect(legendFontFilesFor(own, codepointsOf(empty)).missing).toEqual(codepointsOf(empty))
    expect(legendFontFilesFor(await set('neutral'), codepointsOf(empty)).missing).toEqual([])
  })

  it.each(['neutral', 'modern', 'kawaii', 'gothic', 'starlight', 'pixel', 'electric'] as const)(
    '%s: keeps the characters blank by design, the space first', async id => {
      const own = await set(id)
      // U+0020 sets the baseline; U+3000 is the ideographic space. Both are blank on purpose in every font.
      expect(legendFontFilesFor(own, [0x20, 0x3000]).missing).toEqual([])
      expect(legendFontFilesFor(own, codepointsOf('AEsc')).missing).toEqual([])
    })

  it('keeps zero width characters in the presets that map them, empty as they are', async () => {
    // Electric and Gothic map U+200B (zero width space) and U+200D (zero width joiner) to empty glyphs.
    for (const id of ['gothic', 'electric'] as const) expect(legendFontFilesFor(await set(id), [0x200b, 0x200d]).missing).toEqual([])
  })

  it.each([
    ['starlight', 'hakkou-mincho-600', ['hakkou-mincho-OFL.txt', 'hakkou-mincho-SOURCE.txt']],
    ['electric', '851-gochikakutto-400', ['851-gochikakutto-SOURCE.txt']],
  ] as const)('%s: slices its font like the other presets, with its license files next to the slices', async (id, folder, licenses) => {
    const slices = await set(id)
    expect(SLICED_LEGEND_FONT_PRESETS).toContain(id)
    expect(preset(id).delivery).toBe('slices')
    expect(preset(id).assetUrl).toBeNull()
    for (const file of slices.files) expect(file.url.startsWith('/fonts/legend/' + folder + '/'), file.url).toBe(true)
    // The license file the registry names is one of them, and is served; the whole font is not.
    expect(preset(id).licenseAssetUrl).toBe('/fonts/legend/' + folder + '/' + licenses[0])
    for (const name of licenses) {
      expect(readFileSync(publicFile('/fonts/legend/' + folder + '/' + name))).toEqual(readFileSync('fonts-src/legend/licenses/' + name))
      expect(existsSync('public/fonts/legend/licenses/' + name), name).toBe(false)
    }
    expect(existsSync('public/fonts/legend/' + folder + '.woff2')).toBe(false)
    // A text of a few characters takes a few small files, not the font.
    expect(legendFontFilesFor(slices, codepointsOf('Esc かな A')).files.length).toBeLessThanOrEqual(3)
  })

  it('has no file list for Neo Retro, which is not sliced', async () => {
    expect(await legendFontSliceSet('neo-retro')).toBeUndefined()
  })
})

describe('choosing the files for a text', () => {
  const sample: LegendFontSliceSet = { preset: 'modern', delivery: 'slices', files: [
    { url: '/a.woff2', unicodeRange: 'U+20-7e' },
    { url: '/b.woff2', unicodeRange: 'U+3041-3096' },
    { url: '/c.woff2', unicodeRange: 'U+4e00,U+6570' },
  ] }

  it('takes only the files holding a character of the text, and returns the characters none holds', () => {
    const { files, missing } = legendFontFilesFor(sample, codepointsOf('Fn かな ☆'))
    expect(files.map(file => file.url)).toEqual(['/a.woff2', '/b.woff2'])
    expect(missing).toEqual(['☆'.codePointAt(0)])
    expect(legendFontFilesFor(sample, codepointsOf('数')).files.map(file => file.url)).toEqual(['/c.woff2'])
  })

  it('writes the code points of a text as a unicode-range, and reads them back', () => {
    expect(formatUnicodeRange([0x42, 0x20, 0x41, 0x41, 0x30ede])).toBe('U+20,U+41-42,U+30ede')
    expect(parseUnicodeRange(formatUnicodeRange([0x20, 0x41, 0x42]))).toEqual([[0x20, 0x20], [0x41, 0x42]])
  })

  it('tells which characters each chosen file draws', () => {
    const { drawn } = legendFontFilesFor(sample, codepointsOf('Fnかな'))
    expect([...drawn.values()]).toEqual([[0x46, 0x6e], [0x304b, 0x306a]])
  })

  it('counts characters outside the Basic Multilingual Plane once each', () => {
    expect(codepointsOf('𰻞𰻞a')).toEqual([0x30ede, 0x61])
  })
})

describe('the @font-face rules of a preset', () => {
  it('writes one rule per file under the App-only family, with the file\'s characters', () => {
    const css = legendFontFaceCss(preset('modern'), [{ url: '/m/latin.0123456789.woff2', unicodeRange: 'U+20-7e' },
      { url: '/m/105.abcdef0123.woff2', unicodeRange: 'U+3041-3096' }])
    expect(css.split('\n')).toEqual([
      '@font-face{font-family:"Legend M PLUS 1p";src:url("/m/latin.0123456789.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap;unicode-range:U+20-7e;}',
      '@font-face{font-family:"Legend M PLUS 1p";src:url("/m/105.abcdef0123.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap;unicode-range:U+3041-3096;}',
    ])
  })

  it('uses each preset\'s weight', () => {
    expect(legendFontFaceCss(preset('kawaii'), [{ url: '/k.woff2', unicodeRange: 'U+41' }])).toContain('font-family:"Legend Nikumaru";')
    expect(legendFontFaceCss(preset('kawaii'), [{ url: '/k.woff2', unicodeRange: 'U+41' }])).toContain('font-weight:800;')
    expect(legendFontFaceCss(preset('pixel'), [{ url: '/p.woff2', unicodeRange: 'U+41' }])).toContain('font-weight:700;')
  })
})

describe('adding the rules to the page', () => {
  afterEach(() => { document.head.querySelectorAll('style[data-legend-font-faces]').forEach(style => style.remove()) })

  it('adds a sliced preset\'s rules only when asked, and only once', async () => {
    expect(document.head.querySelector('style[data-legend-font-faces]')).toBeNull()
    await Promise.all([loadLegendFontFaces(resolveLegendFontPreset('modern')), loadLegendFontFaces(resolveLegendFontPreset('modern'))])
    const styles = document.head.querySelectorAll('style[data-legend-font-faces="modern"]')
    expect(styles).toHaveLength(1)
    expect(styles[0].textContent).toContain('font-family:"Legend M PLUS 1p"')
    expect(styles[0].textContent).toContain('unicode-range:')
    expect(document.head.querySelector('style[data-legend-font-faces="kawaii"]')).toBeNull()
  })

  it.each([
    ['electric', 'Legend 851 Gochikakutto', '/fonts/legend/851-gochikakutto-400/', 400],
    ['starlight', 'Legend Hakkou Mincho', '/fonts/legend/hakkou-mincho-600/', 600],
  ] as const)('%s: adds one rule per slice, each with the characters it draws', async (id, family, folder, weight) => {
    await loadLegendFontFaces(resolveLegendFontPreset(id))
    const rules = document.head.querySelector(`style[data-legend-font-faces="${id}"]`)!.textContent!.split('\n')
    expect(rules).toHaveLength((await set(id)).files.length)
    expect(rules.length).toBeGreaterThan(100)
    for (const rule of rules) {
      expect(rule).toContain(`font-family:"${family}";src:url("${folder}`)
      expect(rule).toContain(`font-weight:${weight};`)
      expect(rule).toMatch(/unicode-range:U\+/)
    }
    const range = parseUnicodeRange(rules.map(rule => rule.match(/unicode-range:([^;]+);/)![1]).join(','))
    expect(rangesHave(range, 0x20)).toBe(true)
    expect(rangesHave(range, 'A'.codePointAt(0)!)).toBe(true)
    // Electric's ♡ is an empty glyph, left to Neutral; Starlight draws it.
    expect(rangesHave(range, '♡'.codePointAt(0)!)).toBe(id === 'starlight')
  })

  it('adds nothing for Neo Retro, whose rule is in LEGEND_FONT_FACE_CSS', async () => {
    await loadLegendFontFaces(resolveLegendFontPreset('neo-retro'))
    expect(document.head.querySelector('style[data-legend-font-faces]')).toBeNull()
  })
})
