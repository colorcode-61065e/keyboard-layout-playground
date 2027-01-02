// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { commitDocument } from '../../../core/editor/documentTransaction'
import { createHistory } from '../../../core/editor/history'
import { createDefaultBoard, createDefaultEncoder, createDefaultKey, createDefaultLayout, createDefaultTrackball } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { computePartVisuals } from '../../../core/rendering/partVisual'
import { uToMm } from '../../../core/units/measurement'
import { appI18n } from '../../../shared/i18n/i18n'
import { SelectionInspectorContent } from './KeyInspector'
import type { InspectorSection } from './inspectorNavigation'
import { fitBaseToBall } from './partPropertyOperations'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let host: HTMLElement, root: Root, layout: KeyboardLayout
beforeEach(async () => { await appI18n.changeLanguage('ja'); host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(async () => { act(() => root.unmount()); host.remove(); await appI18n.changeLanguage('en') })

function Inspector({ ids, initial }: { ids: string[]; initial: InspectorSection }) {
  const [value, setValue] = useState(layout), [open, setOpen] = useState<InspectorSection | undefined>(initial)
  return <SelectionInspectorContent layout={value} selection={{ selectedKeyIds: ids, activeKeyId: ids[0] }} issues={[]} interactionActive={false}
    open={open} onOpenChange={setOpen} setSelection={() => {}} commit={() => 'noop'} commitDocument={operation => {
      const result = commitDocument(value, createHistory(), operation)
      layout = result.layout
      setValue(result.layout)
      return result.status
    }} />
}
function show(ids: string[], initial: InspectorSection = 'geometry') {
  layout = createDefaultLayout({ name: '' })
  layout.keys = [createDefaultKey({ id: 'key-1', position: { x: 0, y: 5 }, primary: { width: 1, height: 1 } })]
  layout.parts = [createDefaultTrackball({ id: 't1', position: { x: 0, y: 0 } }), createDefaultTrackball({ id: 't2', position: { x: 4, y: 0 } }),
    createDefaultBoard({ id: 'b1', position: { x: 8, y: 0 } }), createDefaultBoard({ id: 'b2', position: { x: 10, y: 0 } }), createDefaultEncoder({ id: 'e1', position: { x: 12, y: 0 } })]
  act(() => root.render(<Inspector key={ids.join()} ids={ids} initial={initial} />))
}
const field = (label: string) => host.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!
const radio = (value: string) => host.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`)!
const press = (text: string) => act(() => [...host.querySelectorAll('button')].find(button => button.textContent === text)!.click())
function type(label: string, value: string) {
  act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(label), value)
    field(label).dispatchEvent(new Event('input', { bubbles: true })) })
  act(() => { field(label).dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
}
const sections = () => [...host.querySelectorAll('button[aria-expanded] strong')].map(item => item.textContent)
const sizeMm = (index: number) => { const { width, height } = layout.parts[index].shape.primary; return [width, height].map(value => +uToMm(value).toFixed(6)) }

describe('the fields of a trackball', () => {
  it('change the ball without the base, and the base by its two buttons', () => {
    show(['t1'])
    expect([radio('34').checked, field('土台の幅 (u)').value]).toEqual([true, '2.5'])
    act(() => radio('19').click())
    expect([field('ボールの直径 (mm)').value, layout.parts[0].shape.primary.width]).toEqual(['19', 2.5])
    press('土台を目安の大きさにする')
    expect(field('土台の幅 (u)').value).toBe('1.75')
    type('ボールのずれ（縦） (mm)', '-3')
    expect(uToMm(layout.parts[0].circle!.offset!.y)).toBeCloseTo(-3, 9)
    type('ボールの直径 (mm)', '0')
    expect(field('ボールの直径 (mm)').getAttribute('aria-invalid')).toBe('true')
    press('土台をボールに合わせる')
    expect(sizeMm(0)).toEqual([19, 19])
  })
  it('go to several at once', () => {
    show(['t1', 't2'])
    act(() => radio('25').click())
    press('土台を目安の大きさにする')
    expect(layout.parts.slice(0, 2).map(part => part.shape.primary.width)).toEqual([2, 2])
    expect(sections()).toEqual(['形状と位置', '回転', 'スタイル', '所属グループ・タグ'])
  })
})

describe('the color of the base', () => {
  const baseColors = () => layout.parts.slice(0, 2).map(part => part.kind === 'trackball' && part.baseColor)
  const drawn = (index: number) => computePartVisuals(layout.parts[index], 'drawn', '#FFFFFF').flatMap(visual => visual.shape === 'plate' && visual.look.kind === 'drawn' ? [visual.look.fill] : [])
  it('is drawn as it is set, next to that of the ball', () => {
    show(['t1'], 'style')
    expect([...host.querySelectorAll('.inspector-color-field input')].map(input => input.getAttribute('aria-label'))).toEqual(['ボールの色', '土台の色'])
    expect([field('土台の色').value, drawn(0)]).toEqual(['#A7ABB2', ['#A7ABB2']])
    type('土台の色', '#202024')
    expect([field('土台の色').value, drawn(0), baseColors()]).toEqual(['#202024', ['#202024'], ['#202024', '#A7ABB2']])
    expect(layout.parts[0]).toHaveProperty('color', '#E9E9EC')
  })
  it('goes to several at once, but not to one without a base', () => {
    show(['t1', 't2'], 'style')
    type('土台の色', '#F4F1E8')
    press('土台の色を適用')
    expect(baseColors()).toEqual(['#F4F1E8', '#F4F1E8'])
    show(['t1', 't2'])
    layout = fitBaseToBall(['t2']).update(layout)
    act(() => root.render(<Inspector key="one-without" ids={['t1', 't2']} initial="style" />))
    type('土台の色', '#202024')
    press('土台の色を適用')
    expect([field('土台の色').disabled, baseColors()]).toEqual([false, ['#202024', '#A7ABB2']])
  })
  it('cannot be set where there is no base', () => {
    show(['t1'])
    layout = fitBaseToBall(['t1']).update(layout)
    act(() => root.render(<Inspector key="without" ids={['t1']} initial="style" />))
    expect([field('ボールの色').disabled, field('土台の色').disabled, field('土台の色').value]).toEqual([false, true, '#A7ABB2'])
  })
  it('is called Base color in English', async () => {
    await act(async () => { await appI18n.changeLanguage('en') })
    show(['t1'], 'style')
    expect(field('Base color')).not.toBeNull()
  })
})

describe('the fields of a board', () => {
  it('have the type set the size and the name, and another size make it a free one that keeps its name', () => {
    show(['b1'])
    expect([radio('pro-micro').checked, field('名前').value]).toEqual([true, 'Pro Micro'])
    act(() => radio('xiao').click())
    expect([sizeMm(2), field('名前').value]).toEqual([[18, 21], 'XIAO'])
    type('幅 (mm)', '20')
    expect([radio('free').checked, field('名前').value]).toEqual([true, 'XIAO'])
    expect(sections()).toEqual(['形状と位置', '回転', '所属グループ・タグ'])
  })
  it('have the quarter turns, for one and for several', () => {
    for (const ids of [['b1'], ['b1', 'b2']]) {
      show(ids, 'rotation')
      act(() => radio('270').click())
      expect(layout.parts.filter(part => ids.includes(part.id)).map(part => part.rotation)).toEqual(ids.map(() => 270))
      expect(radio('270').checked).toBe(true)
    }
  })
})

it('parts of different kinds, and a key with a part, share only the group and the tags', () => {
  for (const ids of [['t1', 'b1'], ['t1', 'e1'], ['key-1', 't1'], ['key-1', 'b1']]) {
    show(ids, 'membership')
    expect(sections()).toEqual(['所属グループ・タグ'])
  }
})
