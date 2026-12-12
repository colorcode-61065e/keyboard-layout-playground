// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { addEscapeLayer, ESCAPE_RANK, openerToFocus } from './escapeLayers'

const removers: (() => void)[] = []
afterEach(() => { for (const remove of removers.splice(0)) remove(); document.body.replaceChildren() })
const press = (target: EventTarget = document.body) => {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  target.dispatchEvent(event)
  return event
}

it('closes one layer per Escape, nearest the front first, whatever order they opened in', () => {
  const closed: string[] = []
  const open = (name: string, rank: number) => {
    const remove = addEscapeLayer(rank, () => { closed.push(name); remove() })
    removers.push(remove)
  }
  open('sheet', ESCAPE_RANK.sheet)
  open('dialog', ESCAPE_RANK.dialog)
  open('fine', ESCAPE_RANK.fineControls)
  open('menu', ESCAPE_RANK.popup)
  open('zoom', ESCAPE_RANK.popup)
  open('name', ESCAPE_RANK.tooltip)
  for (let i = 0; i < 6; i++) expect(press().defaultPrevented).toBe(true)
  // Among popups, the one opened last goes first.
  expect(closed).toEqual(['name', 'dialog', 'zoom', 'menu', 'fine', 'sheet'])
  expect(press().defaultPrevented).toBe(false)
})

it('leaves an Escape that something inside already handled, such as a field cancelling its edit', () => {
  let closed = 0
  removers.push(addEscapeLayer(ESCAPE_RANK.sheet, () => { closed++ }))
  const field = document.body.appendChild(document.createElement('input'))
  field.addEventListener('keydown', event => event.preventDefault())
  press(field)
  expect(closed).toBe(0)
  press(document.body)
  expect(closed).toBe(1)
})

it('returns focus to the opener, or to the button of the menu the opener was in once that menu is hidden', () => {
  document.body.innerHTML = '<button aria-controls="menu" id="trigger">Menu</button>'
    + '<div id="menu"><ul><li><button id="item">About</button></li></ul></div>'
  const item = document.getElementById('item')!
  expect(openerToFocus(item)).toBe(item)
  document.getElementById('menu')!.hidden = true
  expect(openerToFocus(item)).toBe(document.getElementById('trigger'))
  expect(openerToFocus(document.body)).toBeUndefined()
})
