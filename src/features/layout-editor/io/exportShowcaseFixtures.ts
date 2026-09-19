import { importKle } from '../../../core/io/kle/import'
import { importToml } from '../../../core/io/toml/import'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { IO_SAMPLES } from './showcaseSamples'

export interface ExportShowcaseLayout {
  readonly name: string
  readonly description: string
  readonly layout: KeyboardLayout
}

function imported(index: number): KeyboardLayout {
  const sample = IO_SAMPLES[index]
  const result = sample.format === 'toml' ? importToml(sample.text) : importKle(sample.text)
  if (!result.ok) throw new Error(`Invalid I/O Showcase source: ${sample.name}`)
  return result.layout
}

function oneKey(name: string) {
  const layout = createDefaultLayout({ name })
  layout.keys = [createDefaultKey({ id: 'key-1', position: { x: .125, y: -.05 }, primary: { width: 1, height: 1 } })]
  return layout
}

function kleLoss() {
  const result = importKle(JSON.stringify([{ name: 'KLE loss · unknown source', custom: { retainedOnlyByReuse: true } }, [{ unknown: 7 }, 'A'], ['B'], ['C']]))
  if (!result.ok) throw new Error('Invalid KLE loss fixture')
  const layout = result.layout
  layout.metadata.name = 'KLE loss · Group / Tag / JEWEL / channel / Legend'
  layout.groups = [{ id: 'group-1', name: 'Empty group survives only in TOML', color: '#C9B5DD' }]
  layout.tags = [{ id: 'tag-1', name: 'Tagged', color: '#FFFFFF' }]
  layout.keys[0] = { ...layout.keys[0], groupId: 'group-1', tagIds: ['tag-1'],
    keycapStyle: { profile: 'JEWEL', profileRow: 2, baseColor: '#303034', stoneColor: '#8A63A8' },
    switchMount: 'alps', legend: { ...layout.keys[0].legend, text: { center: 'Formal' },
      kleHtml: { center: '<b>compatibility only</b>' }, colors: { 'top-left': '#FF0000' }, sizes: { 'top-left': 9 } } }
  layout.keys[1] = { ...layout.keys[1], switchMount: undefined }
  layout.keys[2] = { ...layout.keys[2], switchMount: 'choc-v1' }
  layout.editor.gridSpacing = { x: .125, y: .25 }
  layout.editor.showGroups = false
  return layout
}

function kleError(kind: 'newline' | 'size' | 'color' | 'row') {
  const layout = oneKey(`KLE Error · ${kind}`)
  if (kind === 'newline') layout.keys[0].legend.text.center = 'Actual LF\ninside one position'
  if (kind === 'size') layout.keys[0].legend.defaultSize = 0
  if (kind === 'color') layout.keys[0].legend.defaultColor = '#FFFFFF\n#000000'
  if (kind === 'row') layout.keys[0].keycapStyle.profileRow = 1.5
  return layout
}

const measurementOnly = oneKey('Measurement unit only · no KLE loss expected')
measurementOnly.editor.measurementUnit = 'mm'
const tomlError = oneKey('TOML Error · legend size outside format')
tomlError.keys[0].legend.defaultSize = 10
const long = oneKey(`${'長い名前 '.repeat(35)}/control${'\\'}path`)
long.keys[0].keycapStyle = { profile: 'DSA', color: 'not-a-color-' + 'x'.repeat(120) }

export const EXPORT_SHOWCASE_LAYOUTS: readonly ExportShowcaseLayout[] = [
  { name: 'Normal TOML · Run / Entities / mm', description: 'Non-square grid, 0.125u, 18×17mm, mm pitch, Run + independent Key, Unicode/space/multiline Legend.', layout: imported(0) },
  { name: 'Normal KLE · source reuse', description: 'Rotation cluster, fractional coordinates, ISO Enter, inert HTML-like Legend and unknown original property.', layout: imported(1) },
  { name: 'KLE loss collection', description: 'Group/Tag, JEWEL, mount/channel fallback, nondefault Settings, Legend style/HTML and unknown original information.', layout: kleLoss() },
  { name: 'measurementUnit only', description: 'Changing only measurementUnit must not introduce a KLE loss warning.', layout: measurementOnly },
  { name: 'KLE Error · Legend LF', description: 'Actual LF in one Legend position; literal <br> is not substituted.', layout: kleError('newline') },
  { name: 'KLE Error · defaultSize 0', description: 'KLE cannot preserve f:0.', layout: kleError('size') },
  { name: 'KLE Error · defaultColor LF', description: 'A newline cannot remain inside one KLE default color.', layout: kleError('color') },
  { name: 'KLE Error · unsafe profileRow', description: 'A non-integer row is not rounded or clamped.', layout: kleError('row') },
  { name: 'TOML Error · Legend size 10', description: 'A TOML-specific serialization boundary failure; switching formats runs the other adapter independently.', layout: tomlError },
  { name: 'Empty layout', description: 'Zero Key / Group / Tag is a valid export input.', layout: createDefaultLayout({ name: '' }) },
  { name: 'Entities without keys', description: 'Metadata plus empty Group/Tag demonstrates KLE loss with zero Keys.', layout: imported(10) },
  { name: 'Long filename / raw Warning', description: 'Long Unicode filename, separator replacement and a long raw semantic Warning.', layout: long },
]
