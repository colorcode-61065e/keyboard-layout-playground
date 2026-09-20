// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MetadataField } from './MetadataField'

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

async function input(value: string) {
  const textarea = host.querySelector('textarea')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, value)
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
  })
  return textarea
}

it('preserves Unicode, whitespace, newlines, HTML-like text and locale rerenders until Ctrl/Cmd+Enter commits once', async () => {
  const commit = vi.fn(() => 'committed' as const)
  await act(async () => root.render(<MetadataField label="Layout name" value="Old" disabled={false} commit={commit} />))
  const raw = '  日本語\n<title> \\n  '
  const textarea = await input(raw)
  await act(async () => root.render(<MetadataField label="レイアウト名" value="Old" disabled={false} commit={commit} />))
  expect(host.querySelector('textarea')!.value).toBe(raw)
  expect(commit).not.toHaveBeenCalled()
  await act(async () => textarea.dispatchEvent(new KeyboardEvent('keydown', {
    bubbles: true, key: 'Enter', ctrlKey: true,
  })))
  expect(commit).toHaveBeenCalledOnce()
  expect(commit).toHaveBeenCalledWith(raw)
})

it('uses Enter as a newline, Escape and navigation as discard, and dirty blur as one commit', async () => {
  const commit = vi.fn(() => 'committed' as const)
  await act(async () => root.render(<MetadataField label="Author" value="Formal" disabled={false} commit={commit} />))
  let textarea = await input('Draft')
  await act(async () => textarea.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' })))
  expect(commit).not.toHaveBeenCalled()
  await act(async () => textarea.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' })))
  expect(host.querySelector('textarea')!.value).toBe('Formal')
  textarea = await input('Commit on blur')
  await act(async () => textarea.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))
  expect(commit).toHaveBeenCalledWith('Commit on blur')
  textarea = await input('Discard on navigation')
  const navigation = document.createElement('button')
  navigation.dataset.inspectorNavigation = ''
  document.body.append(navigation)
  await act(async () => textarea.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: navigation })))
  expect(host.querySelector('textarea')!.value).toBe('Formal')
  navigation.remove()
})

it('does not commit IME Enter or language-intent blur and replaces a draft when the Formal target changes', async () => {
  const commit = vi.fn(() => 'committed' as const)
  await act(async () => root.render(<MetadataField label="Layout name" value="A" disabled={false} commit={commit} />))
  let textarea = await input('composition draft')
  await act(async () => textarea.dispatchEvent(new KeyboardEvent('keydown', {
    bubbles: true, key: 'Enter', ctrlKey: true, isComposing: true,
  })))
  const language = document.createElement('select')
  language.dataset.displayPreferenceIntent = ''
  document.body.append(language)
  await act(async () => textarea.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: language })))
  expect(commit).not.toHaveBeenCalled()
  expect(host.querySelector('textarea')!.value).toBe('composition draft')
  await act(async () => root.render(<MetadataField label="Layout name" value="B" disabled={false} commit={commit} />))
  textarea = host.querySelector('textarea')!
  expect(textarea.value).toBe('B')
  language.remove()
})
