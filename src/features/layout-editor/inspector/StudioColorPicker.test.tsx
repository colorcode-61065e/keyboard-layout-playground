// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ColorPickerTrigger } from './StudioColorPicker'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { commitKeyProperties, commitKeyProperty } from '../../../core/editor/propertyTransaction'
import { createHistory } from '../../../core/editor/history'
import { undoGeometry, redoGeometry } from '../move/document'
import { forSelectedKeys } from './bulkProperties'
import { setJewelColor, setStandardColor, setProfile } from './keyPropertyOperations'
import { setLegendDefaultColor } from './legendOperations'
import { appI18n } from '../../../shared/i18n/i18n'

let host: HTMLDivElement, root: Root
beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

async function open(value: string | undefined, commit: (color: string) => unknown, disabled = false, stateLabel?: string) {
  await act(async () => root.render(<ColorPickerTrigger value={value} stateLabel={stateLabel} disabled={disabled}
    ariaLabel="Color picker" commit={commit} />))
  const trigger = host.querySelector<HTMLButtonElement>('.inspector-color-picker')!
  if (!disabled) await act(async () => trigger.click())
  return trigger
}

async function change(selector: string, value: string) {
  const input = document.querySelector<HTMLInputElement>(selector)!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function action(label: string) {
  const button = [...document.querySelectorAll<HTMLButtonElement>('.color-picker-dialog button')]
    .find(item => item.textContent === label || item.getAttribute('aria-label') === label)!
  await act(async () => button.click())
}

it('opens from current value, keeps drafts local, and Cancel and Escape return focus without commit', async () => {
  const commit = vi.fn(() => 'committed' as const)
  const trigger = await open('#9958BD', commit)
  expect(document.querySelector<HTMLInputElement>('.color-picker-hex input')!.value).toBe('#9958BD')
  await change('.color-picker-hex input', '#123456')
  expect(commit).not.toHaveBeenCalled()
  await action('Cancel')
  expect(document.querySelector('.color-picker-dialog')).toBeNull()
  expect(document.activeElement).toBe(trigger)
  await act(async () => trigger.click())
  await act(async () => document.querySelector('dialog')!.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true })))
  expect(commit).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(trigger)
})

it('synchronizes HEX, RGB, hue and numeric SV, blocks invalid drafts, and applies once', async () => {
  const commit = vi.fn(() => 'committed' as const)
  await open('#FF0000', commit)
  await change('.color-picker-rgb input', '0')
  expect(document.querySelector<HTMLInputElement>('.color-picker-hex input')!.value).toBe('#000000')
  await change('.color-picker-hex input', '#00FF00')
  expect([...document.querySelectorAll<HTMLInputElement>('.color-picker-rgb input')].map(input => input.value)).toEqual(['0', '255', '0'])
  await change('.color-picker-hex input', '#00')
  expect(document.querySelector<HTMLButtonElement>('.color-picker-apply')!.disabled).toBe(true)
  await change('.color-picker-hex input', '#9958BD')
  expect(document.querySelector<HTMLButtonElement>('.color-picker-apply')!.disabled).toBe(false)
  await change('.color-picker-rgb input', '999')
  expect(document.querySelector<HTMLButtonElement>('.color-picker-apply')!.disabled).toBe(true)
  await change('.color-picker-rgb input', '153')
  await action('Apply')
  expect(commit).toHaveBeenCalledExactlyOnceWith('#9958BD')
})

it('keeps hue stable for achromatic colors and offers keyboard-editable saturation and value', async () => {
  await open('#9958BD', vi.fn(() => 'noop' as const))
  const hue = document.querySelector<HTMLInputElement>('.color-picker-hue input')!
  const selectedHue = hue.value
  await change('.color-picker-hex input', '#FFFFFF')
  expect(hue.value).toBe(selectedHue)
  await change('.color-picker-sv-values input', '100')
  expect(document.querySelector<HTMLInputElement>('.color-picker-hex input')!.value).not.toBe('#FFFFFF')
})

it('maps the keyboard-operable Hue slider to red, green, and blue without committing a draft', async () => {
  const commit = vi.fn(() => 'committed' as const)
  await open('#FF0000', commit)
  const hue = document.querySelector<HTMLInputElement>('.color-picker-hue input')!
  expect(hue.getAttribute('aria-label')).toBe('Hue')
  for (const [degrees, color] of [['0', '#FF0000'], ['120', '#00FF00'], ['240', '#0000FF']]) {
    await change('.color-picker-hue input', degrees)
    expect(hue.value).toBe(degrees)
    expect(document.querySelector<HTMLInputElement>('.color-picker-hex input')!.value).toBe(color)
  }
  expect(commit).not.toHaveBeenCalled()
})

it.each([
  ['ja', '明度', ['赤', '緑', '青']],
  ['en', 'Value', ['Red', 'Green', 'Blue']],
] as const)('uses compact RGB labels and full accessible names in %s', async (locale, valueLabel, names) => {
  await act(async () => { await appI18n.changeLanguage(locale) })
  try {
    await open('#9958BD', vi.fn(() => 'noop' as const))
    const dialog = document.querySelector<HTMLDialogElement>('.color-picker-dialog')!
    expect(dialog.querySelector('.color-picker-sv-values')!.textContent).toContain(valueLabel)
    expect([...dialog.querySelectorAll('.color-picker-rgb label span')].map(item => item.textContent)).toEqual(['R', 'G', 'B'])
    expect([...dialog.querySelectorAll<HTMLInputElement>('.color-picker-rgb input')].map(item => item.getAttribute('aria-label'))).toEqual([...names])
    if (locale === 'ja') expect(dialog.textContent).not.toMatch(/明るさ|>赤<|>緑<|>青</)
  } finally {
    await act(async () => { await appI18n.changeLanguage('en') })
  }
})

it('keeps mixed Current patterned, disabled trigger inert, and invalid raw values outside shared ColorField', async () => {
  const commit = vi.fn(() => 'committed' as const)
  await open(undefined, commit, true, 'Mixed values')
  expect(document.querySelector('.color-picker-dialog')).toBeNull()
  await open(undefined, commit, false, 'Mixed values')
  expect(document.querySelector('.color-picker-previews .color-mixed-swatch')).not.toBeNull()
  await action('Apply')
  expect(commit).toHaveBeenCalledExactlyOnceWith('#000000')
})

function fixture(count: number) {
  const layout = createDefaultLayout({ name: 'Picker transaction' })
  layout.keys = Array.from({ length: count }, (_, i) => createDefaultKey({ id: `key-${i}`, position: { x: i, y: 0 }, primary: { width: 1, height: 1 } }))
  return layout
}

it.each([1, 20])('uses one History entry for %s selected keys after many draft changes', async count => {
  const original = fixture(count)
  let layout = original, history = createHistory()
  await open('#FFFFFF', color => {
    const result = count === 1 ? commitKeyProperty(layout, history, setStandardColor('key-0', color))
      : commitKeyProperties(layout, history, forSelectedKeys(layout.keys, id => setStandardColor(id, color)))
    layout = result.layout; history = result.history; return result.status
  })
  for (const color of ['#123456', '#223344', '#AABBCC']) await change('.color-picker-hex input', color)
  expect(layout).toBe(original); expect(history.past).toHaveLength(0)
  await action('Apply')
  expect(layout.keys.every(key => key.keycapStyle.color === '#AABBCC')).toBe(true)
  expect(history.past).toHaveLength(1)
  const undone = undoGeometry(layout, history)
  expect(undone.layout).toEqual(original)
  expect(redoGeometry(undone.layout, undone.history).layout).toEqual(layout)
})

it.each(['baseColor', 'stoneColor', 'defaultColor'] as const)('applies %s independently through its existing transaction', async field => {
  const original = fixture(3)
  original.keys = original.keys.map(key => setProfile(key.id, 'JEWEL').update(key))
  const before = structuredClone(original)
  let layout = original, history = createHistory()
  await open('#FFFFFF', color => {
    const result = commitKeyProperties(layout, history, forSelectedKeys(layout.keys, id => field === 'defaultColor'
      ? setLegendDefaultColor(id, color) : setJewelColor(id, field, color)))
    layout = result.layout; history = result.history; return result.status
  })
  await change('.color-picker-hex input', '#4455AA')
  expect(layout).toEqual(before)
  await action('Apply')
  expect(history.past).toHaveLength(1)
  for (const [i, key] of layout.keys.entries()) {
    expect(field === 'defaultColor' ? key.legend.defaultColor : key.keycapStyle[field]).toBe('#4455AA')
    expect(key.legend.colors).toEqual(before.keys[i].legend.colors)
  }
  const undone = undoGeometry(layout, history)
  expect(undone.layout).toEqual(before)
})

it('sets hue, saturation and value with sliders on their colour ramps, saturation and value also as numbers', async () => {
  await appI18n.changeLanguage('en')
  await open('#FF0000', vi.fn())
  const ranges = [...document.querySelectorAll<HTMLInputElement>('.color-picker-dialog input[type="range"]')]
  expect(ranges.map(input => input.getAttribute('aria-label'))).toEqual(['Hue', 'Saturation', 'Value'])
  expect(ranges.map(input => input.getAttribute('aria-valuetext'))).toEqual(['0°', '100%', '100%'])
  await change('.color-picker-dialog input[type="range"][aria-label="Value"]', '50')
  expect(document.querySelector<HTMLInputElement>('.color-picker-dialog input[type="number"][aria-label="Value"]')!.value).toBe('50')
  expect(document.querySelector<HTMLInputElement>('.color-picker-hex input')!.value.toUpperCase()).toBe('#800000')
})
