// @vitest-environment jsdom
import { act, useEffect, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { commitDocument, type DocumentOperation } from '../../../core/editor/documentTransaction'
import { createHistory } from '../../../core/editor/history'
import type { SelectionState } from '../../../core/editor/selectionState'
import { createDefaultGroup, createDefaultKey, createDefaultLayout, createDefaultTag } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { appI18n } from '../../../shared/i18n/i18n'
import { EntityManager } from './EntityManager'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const fixture = () => {
  const layout = createDefaultLayout({ name: 'Entities' })
  layout.groups = [createDefaultGroup('group-1', 'Left'), createDefaultGroup('group-2', 'Right')]
  layout.tags = [createDefaultTag('tag-1', 'Home')]
  layout.keys = [createDefaultKey({ id: 'key-1', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'key-2', position: { x: 1, y: 0 }, primary: { width: 1, height: 1 } })]
  layout.keys[0].groupId = 'group-1'
  return layout
}

let host: HTMLDivElement
let root: Root
/** What the harness holds now, read by the tests. */
const live: { layout?: KeyboardLayout; selection?: SelectionState } = {}
const commits = vi.fn()

function Harness() {
  const [layout, setLayout] = useState(fixture)
  const [selected, setSelected] = useState<SelectionState>({ selectedKeyIds: [] })
  useEffect(() => { live.layout = layout; live.selection = selected })
  const commit = (operation: DocumentOperation) => {
    const result = commitDocument(layout, createHistory(), operation)
    commits(result.status)
    if (result.status === 'committed') setLayout(result.layout)
    return result.status
  }
  return <div style={{ overflowY: 'auto' }}><EntityManager layout={layout} selection={selected} issues={validateKeyboardLayout(layout)}
    disabled={false} commit={commit} setSelection={setSelected} draftContext={0} /></div>
}

const buttons = () => [...host.querySelectorAll<HTMLButtonElement>('button')]
const heading = (name: string) => buttons().find(item => item.closest('.inspector-accordion-heading')
  && item.querySelector('strong')?.textContent === name)!
const expanded = (scope = '.entity-accordion') => [...host.querySelectorAll<HTMLButtonElement>(`${scope} .inspector-accordion-heading button[aria-expanded="true"]`)]
  .map(item => item.querySelector('strong')!.textContent)
/** As a pointer presses a button: focus moves to it, then it is clicked. */
const press = (target: HTMLElement) => act(async () => { target.focus(); target.click() })
const type = (input: HTMLInputElement, value: string) => act(async () => {
  input.focus()
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
})

beforeEach(async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host); commits.mockClear()
  await act(async () => { await appI18n.changeLanguage('en') })
  await act(async () => root.render(<Harness />))
})
afterEach(async () => { await act(async () => root.unmount()); host.remove() })

it('opens one section at a time, and one item per list', async () => {
  expect(expanded('.entity-overview')).toEqual([])
  await press(heading('Groups'))
  expect(heading('Groups').getAttribute('aria-expanded')).toBe('true')
  await press(heading('Left'))
  expect(expanded()).toEqual(['Left'])
  const region = document.getElementById(heading('Left').getAttribute('aria-controls')!)!
  expect(region.getAttribute('role')).toBe('region')
  expect(region.getAttribute('aria-labelledby')).toBe(heading('Left').id)
  await press(heading('Right'))
  expect(expanded()).toEqual(['Right'])
  await press(heading('Right'))
  expect(expanded()).toEqual([])
  await press(heading('Tags'))
  expect(heading('Groups').getAttribute('aria-expanded')).toBe('false')
  expect(heading('Tags').getAttribute('aria-expanded')).toBe('true')
})

it('opens the create card in place of the open item, then opens the item it created', async () => {
  await press(heading('Groups'))
  await press(heading('Left'))
  await press(buttons().find(item => item.textContent === '+ New group')!)
  expect(expanded()).toEqual([])
  const card = host.querySelector<HTMLElement>('.entity-create-panel')!
  expect(card.getAttribute('role')).toBe('region')
  await type(card.querySelector<HTMLInputElement>('input[aria-label="New group name"]')!, 'Thumbs')
  await press([...card.querySelectorAll('button')].find(item => item.textContent === 'Create')!)
  expect(live.layout!.groups.map(group => group.name)).toEqual(['Left', 'Right', 'Thumbs'])
  expect(host.querySelector('.entity-create-panel')).toBeNull()
  expect(expanded()).toEqual(['Thumbs'])
})

it('commits a half-typed name when its item is closed or another item opens', async () => {
  await press(heading('Groups'))
  await press(heading('Left'))
  await type(host.querySelector<HTMLInputElement>('.entity-accordion input[aria-label="Name"]')!, 'Left hand')
  await press(heading('Left'))
  expect(live.layout!.groups[0].name).toBe('Left hand')
  await press(heading('Right'))
  await type(host.querySelector<HTMLInputElement>('.entity-accordion input[aria-label="Name"]')!, 'Right hand')
  await press(heading('Left hand'))
  expect(live.layout!.groups[1].name).toBe('Right hand')
  expect(expanded()).toEqual(['Left hand'])
})

it('keeps the item open when Select members changes the selection', async () => {
  await press(heading('Groups'))
  await press(heading('Left'))
  await press(buttons().find(item => item.textContent === 'Select members')!)
  expect(live.selection!.selectedKeyIds).toEqual(['key-1'])
  expect(expanded()).toEqual(['Left'])
})

it('returns to nothing open when the open item is deleted', async () => {
  await press(heading('Groups'))
  await press(heading('Right'))
  await press(buttons().find(item => item.textContent === 'Delete group')!)
  await press(buttons().find(item => item.textContent === 'Delete group only')!)
  expect(live.layout!.groups.map(group => group.id)).toEqual(['group-1'])
  expect(expanded()).toEqual([])
  expect(heading('Groups').getAttribute('aria-expanded')).toBe('true')
})
