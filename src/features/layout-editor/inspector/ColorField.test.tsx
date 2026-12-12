import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ColorField } from './ColorField'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { setProfile, setJewelColor } from './keyPropertyOperations'
import { MultiKeyPropertyEditor } from './MultiKeyPropertyEditor'
import { SelectionInspectorContent } from './KeyInspector'
import { selectionSectionSummary } from './inspectorNavigation'
import type { SelectionInspectorView } from './inspectorNavigation'

function fixture(count = 3) {
  const layout = createDefaultLayout({ name: 'Color UI' })
  layout.keys = Array.from({length: count}, (_, i) => createDefaultKey({id: 'key-' + i, position:{x:i,y:0}, primary:{width:1,height:1}}))
  layout.keys.forEach((key, i) => { key.keycapStyle = {profile:'DSA',color:['#FF0000','#00FF00','#0000FF'][i % 3]}; key.legend.text.center='A'; key.legend.colors.center='#123456' })
  return layout
}
const multi = (layout: ReturnType<typeof fixture>, view: 'style' | 'legend' = 'style') => renderToStaticMarkup(
  <MultiKeyPropertyEditor keys={layout.keys} view={view} unit="u" disabled={false} commit={()=>'noop'} />)
const inspector = (count: number, view: SelectionInspectorView) => {
  const layout = fixture(count)
  return renderToStaticMarkup(<SelectionInspectorContent layout={layout} selection={{selectedKeyIds:layout.keys.map(key=>key.id)}}
    open={view === 'overview' ? undefined : view} onOpenChange={()=>undefined} interactionActive={false} issues={[]} commit={()=>'noop'} commitBulk={()=>'noop'}
    commitDocument={()=>'noop'} setSelection={()=>undefined} />)
}
it.each([1,3])('uses Style and consistent field names for %s selected keys', count => {
  const overview = inspector(count, 'overview'), style = inspector(count, 'style'), mount = inspector(count, 'switch')
  expect(overview.includes('<strong>Style</strong>')).toBe(true); expect(overview.includes('Appearance')).toBe(false)
  expect(style.includes('>Style')).toBe(true); expect(style.includes('aria-label="Profile"')).toBe(true)
  expect(style.includes('aria-label="Color"')).toBe(true)
  // The switch type is a group of tiles named by its legend.
  expect(mount.includes('<legend class="choice-group-label">Switch type</legend>')).toBe(true)
  for (const label of ['Width (u)','Height (u)']) expect(inspector(count,'geometry').includes('aria-label="' + label + '"')).toBe(true)
  expect(inspector(count,'legend').includes('Default legend color')).toBe(true)
  expect(inspector(count,'legend').includes('Default legend size')).toBe(true)
  expect(inspector(count,'legend').includes('aria-label="Default legend size"')).toBe(true)
})
it('uses Default legend color as the accessible name for both Single and Multi', () => {
  const layout = fixture(1); layout.keys[0].legend.defaultColor = '#ABCDEF'
  const single = renderToStaticMarkup(<SelectionInspectorContent layout={layout} selection={{selectedKeyIds:['key-0']}} open="legend" onOpenChange={()=>undefined}
    interactionActive={false} issues={[]} commit={()=>'noop'} commitDocument={()=>'noop'} setSelection={()=>undefined} />)
  for (const html of [single, multi(fixture(),'legend')]) {
    expect(html.includes('aria-label="Default legend color"')).toBe(true)
    expect(html.includes('aria-label="Default legend color picker"')).toBe(true)
  }
})
it('summarizes Style colors and spells Switch Mount / Default Color / Default Size consistently', () => {
  const layout = fixture(), selection = {selectedKeyIds:layout.keys.map(key=>key.id)}
  expect(selectionSectionSummary(layout, selection,'style')).toBe('Profile DSA · Color Mixed')
  expect(selectionSectionSummary(layout, selection,'switch')).toBe('Switch Mount mx')
  expect(selectionSectionSummary(layout, selection,'legend')).toBe('Default Size 5 · Default Color Unset')
})
it('renders a shared app-owned picker and raw input for same valid color', () => {
  const html = renderToStaticMarkup(<ColorField label="Color" value="#ABCDEF" disabled={false} commit={()=>'noop'} />)
  expect(html.includes('type="color"')).toBe(false); expect(html.includes('aria-haspopup="dialog"')).toBe(true)
  expect(html.includes('color-picker-swatch')).toBe(true); expect(html.includes('background-color:#ABCDEF')).toBe(true)
  expect(html.includes('value="#ABCDEF"')).toBe(true); expect(html.includes('color-mixed-swatch')).toBe(false)
})
it.each(['Mixed','Unset'] as const)('presents %s with a neutral swatch and empty raw input, not a first-Key representative', stateLabel => {
  const html = renderToStaticMarkup(<ColorField label="Color" stateLabel={stateLabel} disabled={false} commit={()=>'noop'} />)
  expect(html.includes('placeholder="' + stateLabel + '"')).toBe(true)
  expect(html.includes('color-mixed-swatch')).toBe(true); expect(html.includes('the color the picker starts on is temporary')).toBe(true)
  expect(html.includes('value=""')).toBe(true)
  const mixed = multi(fixture())
  expect(mixed.includes('background-color:#FF0000')).toBe(false)
})
it('keeps Single raw invalid color visible without inventing a picker fallback', () => {
  const html = renderToStaticMarkup(<ColorField label="Color" value="invalid raw color" disabled={false} commit={()=>'noop'} />)
  expect(html.includes('value="invalid raw color"')).toBe(true); expect(html.includes('color-picker-control')).toBe(false)
})
it('keeps mixed Standard/JEWEL picker disabled and enables it immediately after Profile unification', () => {
  const layout = fixture(); layout.keys[0] = setProfile('key-0','JEWEL').update(layout.keys[0])
  let html = multi(layout)
  expect(html.includes('Not applicable')).toBe(true); expect(html.includes('Make the profile the same before changing colors.')).toBe(true)
  expect(/<button[^>]*disabled=""[^>]*>/.test(html)).toBe(true)
  layout.keys = layout.keys.map(key=>setProfile(key.id,'DSA').update(key)); html = multi(layout)
  expect(html.includes('aria-label="Color picker"')).toBe(true)
})
it('renders independent Base / Stone pickers with their own Mixed states', () => {
  const layout = fixture(); layout.keys = layout.keys.map((key,i)=>setJewelColor(key.id,'stoneColor',['#112233','#445566','#778899'][i]).update(setProfile(key.id,'JEWEL').update(key)))
  const html = multi(layout)
  for (const label of ['Base color','Stone color']) expect(html.includes('aria-label="' + label + ' picker"')).toBe(true)
  expect((html.match(/data-color-state="Mixed values"/g) ?? []).length).toBe(2)
})
