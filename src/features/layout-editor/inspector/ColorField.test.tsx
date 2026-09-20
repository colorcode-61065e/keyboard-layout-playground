import { expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ColorField } from './ColorField'
import { attachColorPickerCommit } from './colorPicker'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { commitKeyProperties, commitKeyProperty } from '../../../core/editor/propertyTransaction'
import { createHistory } from '../../../core/editor/history'
import { undoGeometry, redoGeometry } from '../move/document'
import { forSelectedKeys } from './bulkProperties'
import { setStandardColor, setProfile, setJewelColor } from './keyPropertyOperations'
import { setLegendDefaultColor } from './legendOperations'
import { MultiKeyPropertyEditor } from './MultiKeyPropertyEditor'
import { SelectionInspectorContent } from './KeyInspector'
import { selectionSectionSummary } from './inspectorNavigation'
import type { SelectionInspectorView } from './inspectorNavigation'

class Picker extends EventTarget {
  value = '#000000'
  disabled = false
  asInput() { return this as unknown as HTMLInputElement }
  emit(type: string, value = this.value) { this.value = value; this.dispatchEvent(new Event(type)) }
}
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
    view={view} navigate={()=>undefined} interactionActive={false} issues={[]} commit={()=>'noop'} commitBulk={()=>'noop'}
    commitDocument={()=>'noop'} setSelection={()=>undefined} />)
}
it.each([1,3])('uses Style and consistent field names for %s selected keys', count => {
  const overview = inspector(count, 'overview'), style = inspector(count, 'style'), mount = inspector(count, 'switch')
  expect(overview.includes('Open Style')).toBe(true); expect(overview.includes('Appearance')).toBe(false)
  expect(style.includes('>Style')).toBe(true); expect(style.includes('aria-label="Profile"')).toBe(true)
  expect(style.includes('aria-label="Color"')).toBe(true)
  expect(mount.includes('aria-label="Switch mount"')).toBe(true)
  for (const label of ['Width (u)','Height (u)']) expect(inspector(count,'geometry').includes('aria-label="' + label + '"')).toBe(true)
  expect(inspector(count,'legend').includes('Default legend color')).toBe(true)
  expect(inspector(count,'legend').includes('Default legend size')).toBe(true)
  expect(inspector(count,'legend').includes('aria-label="Default legend size"')).toBe(true)
})
it('uses Default legend color as the accessible name for both Single and Multi', () => {
  const layout = fixture(1); layout.keys[0].legend.defaultColor = '#ABCDEF'
  const single = renderToStaticMarkup(<SelectionInspectorContent layout={layout} selection={{selectedKeyIds:['key-0']}} view="legend" navigate={()=>undefined}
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
it('renders a shared native picker and raw input for same valid color', () => {
  const html = renderToStaticMarkup(<ColorField label="Color" value="#ABCDEF" disabled={false} commit={()=>'noop'} />)
  expect(html.includes('type="color"')).toBe(true); expect(html.includes('value="#abcdef"')).toBe(true)
  expect(html.includes('value="#ABCDEF"')).toBe(true); expect(html.includes('color-mixed-swatch')).toBe(false)
})
it.each(['Mixed','Unset'] as const)('presents %s with a neutral swatch and empty raw input, not a first-Key representative', stateLabel => {
  const html = renderToStaticMarkup(<ColorField label="Color" stateLabel={stateLabel} disabled={false} commit={()=>'noop'} />)
  expect(html.includes('placeholder="' + stateLabel + '"')).toBe(true)
  expect(html.includes('color-mixed-swatch')).toBe(true); expect(html.includes('picker start color is temporary')).toBe(true)
  expect(html.includes('value=""')).toBe(true)
  const mixed = multi(fixture())
  expect(mixed.includes('value="#ff0000"')).toBe(false); expect(mixed.includes('value="#FF0000"')).toBe(false)
})
it('keeps Single raw invalid color visible without inventing a picker fallback', () => {
  const html = renderToStaticMarkup(<ColorField label="Color" value="invalid raw color" disabled={false} commit={()=>'noop'} />)
  expect(html.includes('value="invalid raw color"')).toBe(true); expect(html.includes('type="color"')).toBe(false)
})
it('keeps mixed Standard/JEWEL picker disabled and enables it immediately after Profile unification', () => {
  const layout = fixture(); layout.keys[0] = setProfile('key-0','JEWEL').update(layout.keys[0])
  let html = multi(layout)
  expect(html.includes('Not applicable')).toBe(true); expect(html.includes('Unify Profile before editing colors.')).toBe(true)
  expect(/type="color"[^>]*disabled/.test(html)).toBe(true)
  layout.keys = layout.keys.map(key=>setProfile(key.id,'DSA').update(key)); html = multi(layout)
  expect(/type="color"[^>]*disabled/.test(html)).toBe(false); expect(html.includes('aria-label="Color picker"')).toBe(true)
})
it('renders independent Base / Stone pickers with their own Mixed states', () => {
  const layout = fixture(); layout.keys = layout.keys.map((key,i)=>setJewelColor(key.id,'stoneColor',['#112233','#445566','#778899'][i]).update(setProfile(key.id,'JEWEL').update(key)))
  const html = multi(layout)
  for (const label of ['Base color','Stone color']) expect(html.includes('aria-label="' + label + ' picker"')).toBe(true)
  expect((html.match(/data-color-state="Mixed values"/g) ?? []).length).toBe(2)
})
it('opening, live color input, Escape/cancel, blur and cleanup never commit', () => {
  const picker = new Picker(), commit = vi.fn(()=> 'committed' as const), cleanup = attachColorPickerCommit(picker.asInput(),commit)
  picker.emit('click'); picker.emit('focus')
  for (const value of ['#123456','#223344','#abcdef']) picker.emit('input',value)
  picker.emit('keydown'); picker.emit('cancel'); picker.emit('blur')
  expect(commit).not.toHaveBeenCalled()
  cleanup(); picker.emit('change'); expect(commit).not.toHaveBeenCalled()
})
it.each([1,20])('%s-key picker confirmation uses one History entry after many input events, with Undo/Redo', count => {
  const original = fixture(count); let layout = original, history = createHistory()
  const picker = new Picker()
  attachColorPickerCommit(picker.asInput(),value=> {
    const result = count === 1 ? commitKeyProperty(layout,history,setStandardColor('key-0',value))
      : commitKeyProperties(layout,history,forSelectedKeys(layout.keys,id=>setStandardColor(id,value)))
    layout=result.layout; history=result.history; return result.status
  })
  for (const value of ['#123456','#223344','#aabbcc']) picker.emit('input',value)
  expect(layout).toBe(original); expect(history.past).toHaveLength(0)
  picker.emit('change')
  expect(layout.keys.every(key=>key.keycapStyle.color==='#AABBCC')).toBe(true); expect(history.past).toHaveLength(1)
  const undone=undoGeometry(layout,history); expect(undone.layout).toEqual(original)
  expect(redoGeometry(undone.layout,undone.history).layout).toEqual(layout)
})
it.each(['baseColor','stoneColor','defaultColor'] as const)('%s picker applies independently, preserving Legend overrides and undoing atomically', field => {
  const layout=fixture(); layout.keys=layout.keys.map(key=>setProfile(key.id,'JEWEL').update(key))
  const before=structuredClone(layout); let result={layout,history:createHistory()}
  const picker=new Picker()
  attachColorPickerCommit(picker.asInput(),value=> {
    const next=commitKeyProperties(result.layout,result.history,forSelectedKeys(result.layout.keys,id=>field==='defaultColor'
      ? setLegendDefaultColor(id,value) : setJewelColor(id,field,value)))
    result=next; return next.status
  })
  picker.emit('input','#4455aa'); expect(result.layout).toEqual(before); picker.emit('change')
  expect(result.history.past).toHaveLength(1)
  for (const [i,key] of result.layout.keys.entries()) {
    expect(field==='defaultColor' ? key.legend.defaultColor : key.keycapStyle[field]).toBe('#4455AA')
    expect(key.legend.colors).toEqual(before.keys[i].legend.colors)
    if(field!=='baseColor') expect(key.keycapStyle.baseColor).toBe(before.keys[i].keycapStyle.baseColor)
    if(field!=='stoneColor') expect(key.keycapStyle.stoneColor).toBe(before.keys[i].keycapStyle.stoneColor)
  }
  const undone=undoGeometry(result.layout,result.history); expect(undone.layout).toEqual(before)
  expect(redoGeometry(undone.layout,undone.history).layout).toEqual(result.layout)
})
it('ignores disabled picker events and restores its UI value after rejected commits', () => {
  const picker=new Picker(), commit=vi.fn(()=> 'rejected' as const)
  attachColorPickerCommit(picker.asInput(),commit); picker.disabled=true; picker.emit('change','#abcdef')
  expect(commit).not.toHaveBeenCalled(); picker.disabled=false; picker.emit('change','#abcdef')
  expect(commit).toHaveBeenCalledWith('#ABCDEF'); expect(picker.value).toBe('#000000')
})
