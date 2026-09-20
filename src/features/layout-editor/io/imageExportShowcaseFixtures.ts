import { createDefaultGroup, createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout, Key } from '../../../core/model/layout'
import { createInitialLayout } from '../../../app/initialLayout'

export interface ImageExportShowcaseFixture {
  readonly name: string
  readonly description: string
  readonly layout: KeyboardLayout
}

function specialKey(base: Key, rotation: number, legend: string): Key {
  base.legend.text['top-left'] = 'TL  <tag>'
  base.legend.text.center = legend
  base.legend.text['front-center'] = 'Front\n二行'
  return { ...base, rotation }
}

function complexLayout() {
  const layout = createInitialLayout()
  layout.metadata.name = 'Phase13B complex image'
  layout.metadata.author = 'indiviJewel Studio QA'
  layout.appearance.backgroundColor = '#DDEEFF'
  layout.keys.push(specialKey(createDefaultKey({ id: 'iso-rotated', position: { x: -2.5, y: -1.25 },
    primary: { width: 1.25, height: 2 }, secondary: { offsetX: 1.25, offsetY: 1, width: .75, height: 1 },
    stepped: true, profile: 'DCS' }), 17, 'ISO\nEnter'))
  layout.keys.push(specialKey(createDefaultKey({ id: 'jewel', position: { x: 8.2, y: .4 },
    primary: { width: 1.5, height: 1 }, profile: 'JEWEL' }), -23, 'JEWEL ☆'))
  layout.groups.push({ ...createDefaultGroup('long-group', 'Long group name / 長いグループ名 <b>text</b>'), color: '#2D8BBA' })
  layout.keys[layout.keys.length - 2].groupId = 'long-group'
  layout.keys[layout.keys.length - 1].groupId = 'long-group'
  return layout
}

function longTextLayout() {
  const layout = createDefaultLayout({ name: 'Long text and whitespace' })
  layout.metadata.author = 'Author 日本語 <b>plain text</b>'
  const first = createDefaultKey({ id: 'text-1', position: { x: -1, y: 0 }, primary: { width: 3, height: 1 }, profile: 'DCS' })
  first.legend.text.center = 'English  日本語  ♡☆\nsecond line'
  first.legend.text['front-right'] = 'Front clamp'
  const second = createDefaultKey({ id: 'text-2', position: { x: 2.5, y: 1.25 }, primary: { width: 1, height: 1 }, profile: 'DCS' })
  second.legend.text['top-left'] = '1'; second.legend.text['top-center'] = '2'; second.legend.text['top-right'] = '3'
  second.legend.text['center-left'] = '4'; second.legend.text.center = '5'; second.legend.text['center-right'] = '6'
  second.legend.text['bottom-left'] = '7'; second.legend.text['bottom-center'] = '8'; second.legend.text['bottom-right'] = '9'
  second.legend.text['front-left'] = 'F1'; second.legend.text['front-center'] = 'F2'; second.legend.text['front-right'] = 'F3'
  layout.keys = [first, { ...second, rotation: 32 }]
  layout.groups = [{ ...createDefaultGroup('g', 'A very long group name 日本語 HTML-like <script>'), color: '#FF8A65' }]
  layout.keys.forEach(key => { key.groupId = 'g' })
  return layout
}

function metadataLayout() {
  const layout = longTextLayout()
  layout.metadata.name = '  Narrow artwork / 長いタイトル  <title>\nSecond line and literal \\n stays text'
  layout.metadata.author = '作者名 with  spaces\nSecond author line  '
  layout.appearance.backgroundColor = '#20202A'
  layout.keys = layout.keys.slice(0, 1)
  return layout
}

function emptyLayout(entityOnly: boolean) {
  const layout = createDefaultLayout({ name: entityOnly ? 'Entity only' : 'Empty' })
  if (entityOnly) layout.groups = [createDefaultGroup('empty-group', 'Empty group')]
  return layout
}

function overflowLayout() {
  const layout = createDefaultLayout({ name: 'Overflow bounds' })
  layout.keys = [createDefaultKey({ id: 'huge', position: { x: Number.MAX_VALUE, y: 0 }, primary: { width: 1, height: 1 } })]
  return layout
}

function pngProductLimitLayout() {
  const layout = createDefaultLayout({ name: 'PNG total-pixel limit boundary' })
  const key = createDefaultKey({ id: 'large-safe-vector', position: { x: 0, y: 0 },
    primary: { width: 31, height: 31 }, profile: 'DCS' })
  key.legend.text.center = '128 px/u: 4096 × 4096 is rejected\n64 px/u remains available'
  layout.keys = [key]
  layout.appearance.backgroundColor = '#102030'
  return layout
}

function neoRetroBoundaryLayout() {
  const layout = longTextLayout()
  layout.metadata.name = 'Neo Retro PNG boundary'
  layout.appearance.backgroundColor = '#FFF4E8'
  return layout
}

export const IMAGE_EXPORT_SHOWCASE_FIXTURES: readonly ImageExportShowcaseFixture[] = [
  { name: 'Composite · rotated ISO / stepped / JEWEL / negative', description: '通常複合Layout。Group theme、負座標、回転、Secondary、stepped、JEWELを含む。', layout: complexLayout() },
  { name: 'Text · 12 positions / multiline / long names', description: '英字・日本語・記号・連続space・明示改行・HTML風文字列・長いGroup名。', layout: longTextLayout() },
  { name: 'Metadata · long multiline / dark background', description: '狭いArtworkより長いタイトル、作者名、明示改行、前後・連続space、HTML風文字列、暗い背景を確認する。', layout: metadataLayout() },
  { name: 'PNG limit · 4096 × 4096 total pixels', description: '128 px/uは総画素数上限でallocation前に拒否し、64 px/uなら生成できる。SVGにはPNG上限を適用しない。', layout: pngProductLimitLayout() },
  { name: 'Neo Retro · visible / hidden legends', description: 'SettingsでNeo Retroを選択。PNGはLegend表示時に未対応説明、Legend OFFならGroup名を別fontで生成できる。', layout: neoRetroBoundaryLayout() },
  { name: 'Empty document', description: 'TOML / KLEは維持しつつ、SVG / PNG画像は空対象Errorになる。', layout: emptyLayout(false) },
  { name: 'Entity-only document', description: '空Groupだけを持ち、SVG / PNG画像対象KeyなしErrorになる。', layout: emptyLayout(true) },
  { name: 'Finite overflow boundary', description: 'Model上はfiniteだが画像寸法演算がoverflowし、画像bounds Errorになる。', layout: overflowLayout() },
]

export function createPngProbeFixture(): KeyboardLayout {
  const layout = longTextLayout()
  layout.metadata.name = 'PNG technical probe'
  return layout
}
