// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appI18n } from '../../../shared/i18n/i18n'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'
import { PhoneToast, STATUS_MESSAGE_DURATION_MS } from './PhoneToast'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
beforeEach(async () => {
  await appI18n.changeLanguage('en')
  vi.useFakeTimers()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})

const show = (message?: UiMessageDescriptor, persist = false) =>
  act(() => root.render(<PhoneToast message={message} persist={persist}><p data-testid="extra">warnings</p></PhoneToast>))
const toast = () => host.querySelector<HTMLElement>('.message-toast')!
const close = () => host.querySelector<HTMLButtonElement>('.message-toast-close')

describe('phone messages', () => {
  it('lets a success or notice go after about five seconds, keeping the live region mounted', () => {
    show({ code: 'clipboard-success', kind: 'status' })
    expect(STATUS_MESSAGE_DURATION_MS).toBe(5000)
    expect(toast().hidden).toBe(false)
    expect(host.querySelector('[role="status"]')?.textContent).toContain('Copied')
    expect(close()).toBeNull()
    act(() => { vi.advanceTimersByTime(4900) })
    expect(toast().hidden).toBe(false)
    act(() => { vi.advanceTimersByTime(100) })
    expect(toast().hidden).toBe(true)
    expect(host.querySelector('[role="status"]')).not.toBeNull()
    // A new message shows again, even the same kind of message.
    show({ code: 'clipboard-success', kind: 'status' })
    expect(toast().hidden).toBe(false)
  })

  it('keeps an error until it is closed', () => {
    show({ code: 'lifecycle-clipboard-empty', kind: 'alert' })
    expect(host.querySelector('[role="alert"]')?.textContent).not.toBe('')
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(toast().hidden).toBe(false)
    expect(close()?.getAttribute('aria-label')).toBe('Close')
    act(() => { close()!.click() })
    expect(toast().hidden).toBe(true)
  })

  it('keeps a notice that carries warnings, with them, until it is closed', () => {
    show({ code: 'document-imported', kind: 'status', values: { keys: 1, groups: 0, tags: 0 } }, true)
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(toast().hidden).toBe(false)
    expect(host.querySelector('[data-testid="extra"]')).not.toBeNull()
    act(() => { close()!.click() })
    expect(toast().hidden).toBe(true)
    expect(host.querySelector('[data-testid="extra"]')).toBeNull()
  })
})
