import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachLifecycleShortcuts, lifecycleShortcut } from './shortcuts'

function keyboardEvent(properties: Partial<KeyboardEvent> = {}): KeyboardEvent {
  const event = new Event('keydown', { cancelable: true })
  Object.defineProperties(event, Object.fromEntries(Object.entries({ code: 'KeyC', ctrlKey: true,
    altKey: false, metaKey: false, shiftKey: false, isComposing: false, keyCode: 67, ...properties })
    .map(([name, value]) => [name, { value, configurable: true }])))
  return event as KeyboardEvent
}
function setup() {
  const keyboard = new EventTarget()
  const document = { activeElement: undefined as unknown }
  const svg = Object.assign(new EventTarget(), { ownerDocument: document }) as unknown as SVGSVGElement
  document.activeElement = svg
  const commands = { copy: vi.fn(), paste: vi.fn(), remove: vi.fn() }
  let blocked = false
  const detach = attachLifecycleShortcuts({ svg, keyboard: keyboard as unknown as Window,
    isBlocked: () => blocked, ...commands })
  const send = (properties: Partial<KeyboardEvent> = {}) => {
    const event = keyboardEvent(properties)
    keyboard.dispatchEvent(event)
    return event
  }
  return { keyboard, document, svg, commands, detach, send, block: () => { blocked = true } }
}
afterEach(() => { vi.unstubAllGlobals() })

describe('Canvas-only lifecycle keyboard commands', () => {
  it.each([
    { code: 'KeyC', ctrlKey: true, metaKey: false, expected: 'copy' },
    { code: 'KeyV', ctrlKey: true, metaKey: false, expected: 'paste' },
    { code: 'KeyC', ctrlKey: false, metaKey: true, expected: 'copy' },
    { code: 'KeyV', ctrlKey: false, metaKey: true, expected: 'paste' },
    { code: 'Delete', ctrlKey: false, metaKey: false, expected: 'delete' },
  ] as const)('recognizes $expected with Ctrl=$ctrlKey / Cmd=$metaKey', ({ expected, ...keys }) => {
    expect(lifecycleShortcut(keyboardEvent(keys))).toBe(expected)
  })

  it.each([
    { code: 'KeyX', ctrlKey: true }, { code: 'Backspace', ctrlKey: false },
    { code: 'KeyC', ctrlKey: false }, { code: 'KeyV', ctrlKey: false },
    { code: 'Delete', ctrlKey: true }, { code: 'Delete', metaKey: true },
    { code: 'KeyC', shiftKey: true }, { code: 'KeyV', altKey: true },
  ])('does not claim unrelated or modified keys %j', keys => {
    expect(lifecycleShortcut(keyboardEvent(keys))).toBeUndefined()
  })

  it.each(['isComposing', 'keyCode', 'defaultPrevented'] as const)('does not claim IME or previously consumed input: %s', guard => {
    const event = keyboardEvent(guard === 'isComposing' ? { isComposing: true }
      : guard === 'keyCode' ? { keyCode: 229 } : {})
    if (guard === 'defaultPrevented') event.preventDefault()
    expect(lifecycleShortcut(event)).toBeUndefined()
  })

  it.each(['input', 'textarea', 'select', 'search', 'contenteditable descendant', 'role textbox', 'button'])('keeps native copy/paste/delete for %s targets', name => {
    const h = setup()
    const target = { closest: vi.fn(() => ({ name })) } as unknown as EventTarget
    for (const keys of [{ code: 'KeyC' }, { code: 'KeyV' }, { code: 'Delete', ctrlKey: false }]) {
      const event = h.send({ ...keys, target })
      expect(event.defaultPrevented).toBe(false)
    }
    expect(h.commands.copy).not.toHaveBeenCalled()
    expect(h.commands.paste).not.toHaveBeenCalled()
    expect(h.commands.remove).not.toHaveBeenCalled()
    h.detach()
  })

  it('only the focused Canvas instance owns shortcuts and detach releases ownership', () => {
    const first = setup()
    first.document.activeElement = undefined
    expect(first.send().defaultPrevented).toBe(false)
    expect(first.commands.copy).not.toHaveBeenCalled()
    const second = setup()
    expect(second.send().defaultPrevented).toBe(true)
    expect(second.commands.copy).toHaveBeenCalledTimes(1)
    expect(first.commands.copy).not.toHaveBeenCalled()
    second.detach()
    expect(second.send().defaultPrevented).toBe(false)
    expect(second.commands.copy).toHaveBeenCalledTimes(1)
    first.detach()
  })

  it('does not claim any command while placement/pan/move/transform ownership is active', () => {
    const h = setup()
    h.block()
    for (const keys of [{ code: 'KeyC' }, { code: 'KeyV' }, { code: 'Delete', ctrlKey: false }]) {
      expect(h.send(keys).defaultPrevented).toBe(false)
    }
    expect(h.commands.copy).not.toHaveBeenCalled()
    expect(h.commands.paste).not.toHaveBeenCalled()
    expect(h.commands.remove).not.toHaveBeenCalled()
    h.detach()
  })

  it('dispatches only internal actions without accessing OS Clipboard, even for empty internal Paste', () => {
    const os = { get clipboard(): never { throw new Error('OS clipboard must not be accessed') } }
    vi.stubGlobal('navigator', os)
    const h = setup()
    h.send()
    h.send({ code: 'KeyV' })
    h.send({ code: 'Delete', ctrlKey: false })
    expect(h.commands.copy).toHaveBeenCalledTimes(1)
    expect(h.commands.paste).toHaveBeenCalledTimes(1)
    expect(h.commands.remove).toHaveBeenCalledTimes(1)
    h.detach()
  })
})
