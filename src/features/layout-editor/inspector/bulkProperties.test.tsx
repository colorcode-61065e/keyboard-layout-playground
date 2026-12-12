import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { Key, StandardKeycapProfile, SwitchMount } from '../../../core/model/layout'
import { commitKeyProperties } from '../../../core/editor/propertyTransaction'
import type { KeyPropertyOperation } from '../../../core/editor/propertyTransaction'
import { createHistory } from '../../../core/editor/history'
import { undoGeometry, redoGeometry } from '../move/document'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { bulkValue, bulkLabel, bulkColorKind, bulkGeometryValue, forSelectedKeys, planLegendMove, legendSlotHasData } from './bulkProperties'
import { setPrimarySize, setProfile, setStandardColor, setJewelColor, setSwitchMount } from './keyPropertyOperations'
import { setLegendDefaultColor } from './legendOperations'
import { parseMeasurement } from './measurement'
import { SelectionInspectorContent } from './KeyInspector'
import { MultiKeyPropertyEditor } from './MultiKeyPropertyEditor'
import { createMultiPropertyFixture, MULTI_PROPERTY_CASES } from './multiPropertyFixtures'
import { exportToml } from '../../../core/io/toml/export'
import { importToml } from '../../../core/io/toml/import'
import { exportKle } from '../../../core/io/kle/export'
import { importKle } from '../../../core/io/kle/import'

function fixture(count = 3) {
  const layout = createDefaultLayout({ name: 'Bulk properties' })
  layout.keys = Array.from({length: count}, (_, i) => ({ ...createDefaultKey({ id: 'k' + i,
    position: { x: i * 2, y: -1 }, primary: { width: [.84, 1.25, 2][i % 3], height: 1 },
    secondary: i === 1 ? { offsetX: -.25, offsetY: .1, width: 1.5, height: .5 } : undefined }), rotation: i * 15 % 360 }))
  layout.keys.forEach((key, i) => { key.legend.text.center = 'A'; key.kleRoundTrip = { originalPosition: {...key.position} }; key.keycapStyle.profileRow = i + 1 })
  layout.kleRoundTrip = { originalRows: [['original']] }
  return layout
}
function commit(layout: ReturnType<typeof fixture>, make: (id: string) => KeyPropertyOperation) {
  return commitKeyProperties(layout, createHistory(), forSelectedKeys(layout.keys, make))
}
function historyRoundTrip(layout: ReturnType<typeof fixture>, result: ReturnType<typeof commit>) {
  expect(result.status).toBe('committed'); expect(result.history.past).toHaveLength(1)
  const undo = undoGeometry(result.layout, result.history)
  expect(undo.layout).toEqual(layout)
  expect(redoGeometry(undo.layout, undo.history).layout).toEqual(result.layout)
  expect(result.layout.kleRoundTrip).toBe(layout.kleRoundTrip)
  expect(result.layout.keys.map(key => key.kleRoundTrip)).toEqual(layout.keys.map(key => key.kleRoundTrip))
}
it.each([['Width', 1, 2], ['Profile', 'DSA', 'LAK'], ['Mount', 'mx', 'choc-v1'], ['Legend Color', '#000000', 'invalid'], ['Legend Size', 3, 5]])('%s raw state distinctions', (_field, a, b) => {
  expect(bulkValue([a, a])).toEqual({kind: 'same', value: a})
  expect(bulkValue([undefined, undefined])).toEqual({kind: 'unset'})
  expect(bulkValue([a, undefined]).kind).toBe('mixed')
  expect(bulkValue([a, b]).kind).toBe('mixed')
  expect(bulkValue([a, b, undefined]).kind).toBe('mixed')
  expect(bulkValue([]).kind).toBe('not-applicable')
})
it('uses geometry epsilon only for presentation, preserving raw values until edit', () => {
  const layout = fixture(); layout.keys[0].shape.primary.width = 1; layout.keys[1].shape.primary.width = 1 + 1e-10
  const before = structuredClone(layout)
  expect(bulkGeometryValue(layout.keys.slice(0, 2), 'width').kind).toBe('same')
  expect(bulkGeometryValue(layout.keys, 'width').kind).toBe('mixed')
  expect(layout).toEqual(before)
})
it.each(['width', 'height'] as const)('edits Primary %s without changing position, rotation or Secondary', field => {
  const layout = fixture(); const result = commit(layout, id => setPrimarySize(id, field, 1.125))
  historyRoundTrip(layout, result)
  result.layout.keys.forEach((key, i) => {
    expect(key.shape.primary[field]).toBe(1.125)
    expect(key.position).toEqual(layout.keys[i].position); expect(key.rotation).toBe(layout.keys[i].rotation)
    expect(key.shape.secondary).toEqual(layout.keys[i].shape.secondary)
    expect(key.keycapStyle).toEqual(layout.keys[i].keycapStyle)
  })
  expect(commit(result.layout, id => setPrimarySize(id, field, 1.125)).status).toBe('noop')
})
it('supports Width + Height in one atomic batch without scaling positions', () => {
  const layout = fixture()
  const result = commit(layout, id => ({keyId: id, update: key => setPrimarySize(id, 'height', 2).update(setPrimarySize(id, 'width', 1).update(key))}))
  historyRoundTrip(layout, result)
  expect(result.layout.keys.map(key => key.shape.primary)).toEqual(layout.keys.map(() => ({width: 1, height: 2})))
})
it.each([0, -1, NaN, Infinity])('blocks invalid Primary dimension %s atomically', value => {
  const layout = fixture(), result = commit(layout, id => setPrimarySize(id, 'width', value))
  expect(result.status).toBe('rejected'); expect(result.layout).toBe(layout); expect(result.history.past).toHaveLength(0)
})
it.each([['u', '0.125', .125], ['mm', '19.05', 1], ['mm', '18', 18 / 19.05]] as const)('uses existing %s measurement parsing', (unit, draft, value) => {
  const parsed = parseMeasurement(draft, unit); expect(parsed).toEqual({ok: true, valueU: value})
  if (parsed.ok) expect(commit(fixture(), id => setPrimarySize(id, 'width', parsed.valueU)).layout.keys.every(key => key.shape.primary.width === value)).toBe(true)
})
it.each([2, 20, 100])('%s selected keys still create one History entry', count => { const layout = fixture(count); historyRoundTrip(layout, commit(layout, id => setPrimarySize(id, 'width', 1))) })
it.each(['DSA', 'LAK', 'JEWEL'] as const)('matches single-Key Profile conversion to %s for Standard/JEWEL/mixed', profile => {
  for (const initial of ['standard', 'jewel', 'mixed']) {
    const layout = fixture()
    layout.keys = layout.keys.map((key, i) => setProfile(key.id, initial === 'jewel' || (initial === 'mixed' && i === 0) ? 'JEWEL' : (['DSA', 'LAK', 'OEM'] as StandardKeycapProfile[])[i]).update(key))
    const expected = layout.keys.map(key => setProfile(key.id, profile).update(key))
    const result = commit(layout, id => setProfile(id, profile))
    expect(result.layout.keys).toEqual(expected)
    expect(result.layout.keys.map(key => key.keycapStyle.profileRow)).toEqual([1, 2, 3])
    if (result.status === 'committed') historyRoundTrip(layout, result)
    else expect(result.history.past).toHaveLength(0)
  }
})
it('preserves raw Standard colors, including Warning values', () => {
  const layout = fixture(); layout.keys[0].keycapStyle = {profile: 'DSA', color: 'invalid-one'}
  layout.keys[1].keycapStyle = {profile: 'DSA', color: 'invalid-two'}
  expect(bulkColorKind(layout.keys)).toBe('standard')
  expect(bulkValue(layout.keys.map(key => key.keycapStyle.color)).kind).toBe('mixed')
  const result = commit(layout, id => setStandardColor(id, 'raw invalid color'))
  historyRoundTrip(layout, result)
  expect(result.layout.keys.every(key => key.keycapStyle.color === 'raw invalid color')).toBe(true)
  expect(result.issues.some(issue => issue.severity === 'warning')).toBe(true)
})
it.each(['baseColor', 'stoneColor'] as const)('edits JEWEL %s independently and keeps the other raw color', field => {
  const layout = fixture(); layout.keys = layout.keys.map(key => setProfile(key.id, 'JEWEL').update(key))
  layout.keys[0] = setJewelColor(layout.keys[0].id, field, '#123456').update(layout.keys[0])
  expect(bulkValue(layout.keys.map(key => key.keycapStyle[field])).kind).toBe('mixed')
  const result = commit(layout, id => setJewelColor(id, field, '#ABCDEF')); historyRoundTrip(layout, result)
  expect(result.layout.keys.every(key => key.keycapStyle[field] === '#ABCDEF')).toBe(true)
  const other = field === 'baseColor' ? 'stoneColor' : 'baseColor'
  expect(result.layout.keys.map(key => key.keycapStyle[other])).toEqual(layout.keys.map(key => key.keycapStyle[other]))
})
it.each(['mx', 'choc-v1', 'choc-v2', 'alps', 'other', undefined] as const)('applies Switch Mount %s, allowing narrow MX warnings', mount => {
  const layout = fixture(); delete layout.keys[2].switchMount
  const result = commit(layout, id => setSwitchMount(id, mount as SwitchMount | undefined)); historyRoundTrip(layout, result)
  expect(result.layout.keys.map(key => key.switchMount)).toEqual([mount, mount, mount])
  if (mount === 'mx') expect(result.issues.some(issue => issue.path.endsWith('.switchMount') && issue.severity === 'warning')).toBe(true)
})
it('applies only Legend Default Color and preserves position overrides', () => {
  const layout = fixture(); layout.keys[0].legend.colors.center = '#FF0000'; layout.keys[0].legend.sizes.center = 2
  const result = commit(layout, id => setLegendDefaultColor(id, '#FFFFFF')); historyRoundTrip(layout, result)
  expect(result.layout.keys.every(key => key.legend.defaultColor === '#FFFFFF')).toBe(true)
  expect(result.layout.keys[0].legend.colors.center).toBe('#FF0000'); expect(result.layout.keys[0].legend.sizes.center).toBe(2)
})
it('moves text, position color/size and inert HTML together, preserving defaults and empty-source keys', () => {
  const layout = fixture()
  layout.keys[0].legend = {text: {center:'A'}, colors: {center:'#123456'}, sizes: {center:2}, kleHtml: {center:'<script>inert</script>'}, defaultColor:'#FF0000', defaultSize:5}
  layout.keys[2].legend.text = {}; layout.keys[2].legend.text['top-left'] = 'destination only'
  const plan = planLegendMove(layout.keys, 'center', 'top-left')
  const result = commitKeyProperties(layout, createHistory(), plan.operations); historyRoundTrip(layout, result)
  expect(result.layout.keys[0].legend).toEqual({text:{'top-left':'A'}, colors:{'top-left':'#123456'}, sizes:{'top-left':2}, kleHtml:{'top-left':'<script>inert</script>'}, defaultColor:'#FF0000', defaultSize:5})
  expect(result.layout.keys[2]).toEqual(layout.keys[2]); expect(legendSlotHasData(result.layout.keys[0], 'center')).toBe(false)
})
it.each(['text', 'colors', 'sizes', 'kleHtml'] as const)('treats %s alone as data and blocks the whole move on a destination collision', field => {
  const layout = fixture(); const value = field === 'sizes' ? 2 : field === 'text' ? '' : '#112233'
  const source = { ...layout.keys[0].legend, text: {}, [field]: {center: value} }
  layout.keys[0].legend = source as Key['legend']
  expect(legendSlotHasData(layout.keys[0], 'center')).toBe(true)
  layout.keys[1].legend = {text:{center:'B'}, colors:{}, sizes:{}, [field]: {center: value, 'top-left':value}} as Key['legend']
  const before = structuredClone(layout), plan = planLegendMove(layout.keys, 'center', 'top-left')
  expect(plan.collisionKeyIds).toEqual(['k1']); expect(plan.operations).toHaveLength(0); expect(layout).toEqual(before)
})
it.each([['center','center'], ['front-left','top-left']] as const)('keeps %s → %s no-op out of History', (from, to) => {
  const layout = fixture(), plan = planLegendMove(layout.keys, from, to)
  const result = commitKeyProperties(layout, createHistory(), plan.operations)
  expect(result.status).toBe('noop'); expect(result.history.past).toHaveLength(0)
})
it.each(['TOML','KLE'])('preserves moved slots through %s adapters', format => {
  const layout = fixture(); layout.keys[0].legend.colors.center = '#123456'; layout.keys[0].legend.sizes.center = 2
  const moved = commitKeyProperties(layout, createHistory(), planLegendMove(layout.keys, 'center', 'top-right').operations).layout
  const exported = format === 'TOML' ? exportToml(moved) : exportKle(moved)
  expect(exported.ok).toBe(true); if (!exported.ok) return
  const imported = format === 'TOML' ? importToml(exported.text) : importKle(exported.text)
  expect(imported.ok).toBe(true); if (!imported.ok) return
  expect(imported.layout.keys[0].legend.text['top-right']).toBe('A')
  // KLE slot 0 can canonicalize its override into the default; compare its effective value.
  expect(imported.layout.keys[0].legend.colors['top-right'] ?? imported.layout.keys[0].legend.defaultColor).toBe('#123456')
  expect(imported.layout.keys[0].legend.sizes['top-right'] ?? imported.layout.keys[0].legend.defaultSize).toBe(2)
})
it.each(['geometry','style','switch','legend'] as const)('opens multi %s in place, with no Back and no single-Key geometry controls', view => {
  const layout = fixture(); const selection = {selectedKeyIds:layout.keys.map(key => key.id), activeKeyId:'k2'}
  const html = renderToStaticMarkup(<SelectionInspectorContent layout={layout} selection={selection} open={view} onOpenChange={()=>undefined}
    issues={[]} interactionActive={false} commit={()=>'noop'} commitBulk={()=>'noop'} commitDocument={()=>'noop'} setSelection={()=>undefined} />)
  expect(html.includes('Back to selected keys overview')).toBe(false)
  expect(html.match(/aria-expanded="true" aria-controls="[^"]+"><strong>/g)).toHaveLength(1)
  expect(html.includes('Position X')).toBe(false); expect(html.includes('Profile Row')).toBe(false)
  expect(html.includes('3 keys')).toBe(true)
})
it('keeps Legend Move source, destination, and action in one visual control row', () => {
  const html = renderToStaticMarkup(<MultiKeyPropertyEditor keys={fixture().keys} view="legend" unit="u" disabled={false} commit={() => 'noop'} />)
  expect(html).toContain('class="legend-move-controls"')
  // Source and destination are position tiles, as a single Key's picker: the top 3 × 3, then the front row.
  expect(html).toContain('<legend class="choice-group-label">From</legend>')
  expect(html).toContain('<legend class="choice-group-label">To</legend>')
  expect(html.match(/type="radio"/g)).toHaveLength(24)
  expect(html).toContain('aria-label="Top left"')
  expect(html).toContain('>Move</button>')
})
it('disables mixed-profile Color, enabling the correct controls after Profile unification', () => {
  const layout = createMultiPropertyFixture('jewel')
  const render = (keys: Key[]) => renderToStaticMarkup(<MultiKeyPropertyEditor keys={keys} view="style" unit="u" disabled={false} commit={()=>'noop'} />)
  const mixed = render(layout.keys)
  expect(mixed.includes('Make the profile the same before changing colors.')).toBe(true)
  expect(mixed.includes('placeholder="Not applicable"')).toBe(true)
  for (const profile of ['DSA','JEWEL'] as const) {
    const html = render(layout.keys.map(key => setProfile(key.id, profile).update(key)))
    expect(html.includes('Unify Profile')).toBe(false)
    expect(html.includes(profile === 'DSA' ? 'Apply Color' : 'Apply Base color')).toBe(true)
  }
})
it('keeps summary raw and updates after a property edit', () => {
  expect(bulkLabel(bulkValue([undefined, 3]))).toBe('Mixed')
  expect(bulkLabel(bulkValue([undefined, undefined]))).toBe('Unset')
  const layout = fixture(); const changed = commit(layout, id => setProfile(id, 'DSA'))
  expect(bulkLabel(bulkValue(changed.layout.keys.map(key => key.keycapStyle.profile)))).toBe('DSA')
})
it.each(MULTI_PROPERTY_CASES)('validates Showcase %s without errors', id => {
  expect(validateKeyboardLayout(createMultiPropertyFixture(id)).filter(issue => issue.severity === 'error')).toEqual([])
})

it('retains the existing KLE top-left independent-color loss warning without changing the Formal move', () => {
  const layout = fixture(); layout.keys[0].legend.colors.center = '#123456'
  const moved = commitKeyProperties(layout, createHistory(), planLegendMove(layout.keys, 'center', 'top-left').operations).layout
  expect(moved.keys[0].legend.colors['top-left']).toBe('#123456')
  const exported = exportKle(moved)
  expect(exported.issues.some(issue => issue.code === 'kle.export.legend_colors_loss')).toBe(true)
})

it.each(['text', 'colors', 'sizes', 'kleHtml'] as const)('moves an override-only or HTML-only source for %s', field => {
  const layout = fixture(); const value = field === 'sizes' ? 2 : field === 'text' ? '' : '#123456'
  layout.keys.forEach(key => { key.legend = {text:{}, colors:{}, sizes:{}, [field]:{center:value}} as Key['legend'] })
  const result = commitKeyProperties(layout, createHistory(), planLegendMove(layout.keys, 'center', 'front-right').operations)
  historyRoundTrip(layout, result)
  for (const key of result.layout.keys) {
    expect(key.legend[field]?.center).toBeUndefined()
    expect(key.legend[field]?.['front-right']).toBe(value)
  }
})
it('revalidates affected TOML Run Hints through the common Property path', () => {
  const layout = fixture(); layout.tomlRunHints = [{keyIds:['k2','k0','k1'], direction:'row', sourceOrder:0}]
  const changed = commit(layout, id => setPrimarySize(id, 'width', 1))
  expect(changed.status).toBe('committed'); expect(changed.layout.tomlRunHints).toBeUndefined()
})
