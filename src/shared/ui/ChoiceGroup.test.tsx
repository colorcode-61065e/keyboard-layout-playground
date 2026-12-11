// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { appI18n } from '../i18n/i18n'
import { ChoiceGroup } from './ChoiceGroup'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
beforeEach(async () => {
  await appI18n.changeLanguage('en')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const options = [{ value: 'u', label: 'u', ariaLabel: 'u — key units' }, { value: 'mm', label: 'mm', ariaLabel: 'mm — millimeters' }] as const
const radios = () => [...host.querySelectorAll<HTMLInputElement>('input[type="radio"]')]

describe('choice groups', () => {
  it('are radio buttons in a named group, the value checked, with short labels named in full', () => {
    const chosen: string[] = []
    act(() => root.render(<ChoiceGroup variant="segment" label="Measurement unit" value="u" options={options} onChange={value => chosen.push(value)} />))
    expect(host.querySelector('fieldset legend')?.textContent).toBe('Measurement unit')
    expect(radios().map(radio => radio.checked)).toEqual([true, false])
    expect(radios()[1].getAttribute('aria-label')).toBe('mm — millimeters')
    expect(new Set(radios().map(radio => radio.name)).size).toBe(1)
    act(() => { host.querySelectorAll<HTMLElement>('.choice-name')[1].click() })
    expect(chosen).toEqual(['mm'])
  })

  it('can keep the legend for screen readers only, still naming the group', () => {
    act(() => root.render(<ChoiceGroup variant="cards" hideLabel label="Snap mode" value="grid" onChange={() => {}}
      options={[{ value: 'grid', label: 'Grid', description: 'Snaps to the grid.' }]} />))
    const legend = host.querySelector('fieldset > legend')!
    // A fieldset takes its accessible name from its first legend, shown or not.
    expect(legend.parentElement!.firstElementChild).toBe(legend)
    expect(legend.textContent).toBe('Snap mode')
    expect(legend.className).toBe('choice-visually-hidden')
  })

  it('lays tiles out in columns and sections, and cards with their description', () => {
    act(() => root.render(<ChoiceGroup variant="grid" label="Position" value="b" columns={3} onChange={() => {}}
      sections={[{ label: 'Top', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] }, { label: 'Front', options: [{ value: 'c', label: 'C' }] }]} />))
    expect(host.querySelectorAll('.choice-section')).toHaveLength(2)
    expect(host.querySelector<HTMLElement>('.choice-options')!.style.getPropertyValue('--choice-columns')).toBe('3')
    act(() => root.render(<ChoiceGroup variant="cards" label="Snap" value="grid" onChange={() => {}}
      options={[{ value: 'grid', label: 'Grid', description: 'Snaps to the grid.' }]} />))
    expect(host.querySelector('.choice-description')?.textContent).toBe('Snaps to the grid.')
  })

  it('shows mixed values with nothing chosen, a dot on each held value, and the most common as the keyboard start', () => {
    act(() => root.render(<ChoiceGroup variant="grid" label="Switch" value={undefined} mixed={['mx', 'alps', 'alps']} onChange={() => {}}
      options={[{ value: 'mx', label: 'MX' }, { value: 'alps', label: 'Alps' }, { value: 'other', label: 'Other' }]} />))
    expect(radios().some(radio => radio.checked)).toBe(false)
    expect([...host.querySelectorAll('.choice')].map(choice => choice.hasAttribute('data-held'))).toEqual([true, true, false])
    expect(radios().map(radio => radio.tabIndex)).toEqual([-1, 0, -1])
    const fieldset = host.querySelector('fieldset')!
    expect(host.querySelector(`#${CSS.escape(fieldset.getAttribute('aria-describedby')!)}`)?.textContent).toBe('Mixed values')
  })
})
