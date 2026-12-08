// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EditorView } from '@codemirror/view'
import { appI18n } from '../../shared/i18n/i18n'
import { readTomlHandoff, tomlHandoffUrl } from '../../shared/tomlHandoff'
import { TomlEditorPage } from './TomlEditorPage'
import { TOML_EDITOR_SAMPLE } from './sample'

const DRAFT_KEY = 'indivijewel-box:toml-editor-draft'
let host: HTMLDivElement
let root: Root

beforeEach(() => {
  // jsdom has no layout; CodeMirror only measures text when it scrolls the cursor into view.
  Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect ??= () => new DOMRect()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  window.localStorage.clear()
  window.history.replaceState(null, '', '/toml-editor')
  host = document.createElement('div')
  document.body.append(host)
})

afterEach(async () => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
  await appI18n.changeLanguage('en')
})

function render() {
  root = createRoot(host)
  act(() => root.render(<TomlEditorPage />))
}

function editor(): EditorView {
  const view = EditorView.findFromDOM(host.querySelector('.cm-editor') as HTMLElement)
  if (!view) throw new Error('No editor')
  return view
}

function type(text: string) {
  const view = editor()
  act(() => { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }) })
  act(() => { vi.advanceTimersByTime(200) })
}

const status = () => host.querySelector('.toml-editor-status')?.textContent

it('opens with the sample and shows its layout', () => {
  render()
  expect(editor().state.doc.toString()).toBe(TOML_EDITOR_SAMPLE)
  expect(status()).toBe('18 keys')
  expect(host.querySelectorAll('.toml-editor-artwork')).toHaveLength(1)
  expect(host.querySelector('.toml-editor-artwork')?.hasAttribute('data-stale')).toBe(false)
})

it('follows the text and keeps the last layout while the text is broken', () => {
  render()
  type('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A", "B", "C"]\n')
  expect(status()).toBe('3 keys')
  type('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A", "B", "C"\n')
  expect(status()).toMatch(/^1 error · /)
  expect(host.querySelector('.toml-editor-artwork')?.hasAttribute('data-stale')).toBe(true)
  // The issue names its line and moves the cursor there.
  const issue = host.querySelector<HTMLButtonElement>('.toml-editor-issues li[data-severity="error"] button')!
  expect(issue.textContent).toMatch(/^Line \d+/)
  act(() => issue.click())
  const line = Number(/^Line (\d+)/.exec(issue.textContent!)![1])
  expect(editor().state.doc.lineAt(editor().state.selection.main.head).number).toBe(line)
})

it('opens the checked layout in the Playground only when it loads', () => {
  render()
  type('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A"]\n')
  const link = host.querySelector<HTMLAnchorElement>('a.toml-editor-primary')!
  expect(link.getAttribute('target')).toBe('_blank')
  const url = new URL(link.getAttribute('href')!, 'https://example.test')
  expect(url.pathname).toBe('/')
  expect(readTomlHandoff(url.hash)).toBe('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A"]\n')
  type('version = 1\n[[run]]\n')
  expect(host.querySelector('a.toml-editor-primary')).toBeNull()
  expect(host.querySelector('.toml-editor-primary')?.getAttribute('aria-disabled')).toBe('true')
})

it('keeps a draft and prefers TOML handed over in the URL', () => {
  render()
  type('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["Draft"]\n')
  expect(window.localStorage.getItem(DRAFT_KEY)).toContain('Draft')
  act(() => root.unmount())

  render()
  expect(editor().state.doc.toString()).toContain('Draft')
  act(() => root.unmount())

  window.history.replaceState(null, '', tomlHandoffUrl('/toml-editor', 'version = 1\n# handed over\n'))
  render()
  expect(editor().state.doc.toString()).toBe('version = 1\n# handed over\n')
  expect(window.location.hash).toBe('')
})

it('resets to the sample as one undoable step', () => {
  render()
  type('version = 1\n')
  const sample = [...host.querySelectorAll('button')].find(button => button.textContent === 'Reset to sample')!
  act(() => sample.click())
  expect(editor().state.doc.toString()).toBe(TOML_EDITOR_SAMPLE)
  act(() => sample.click())
  type('version = 1\n')
  act(() => sample.click())
  expect(editor().state.doc.toString()).toBe(TOML_EDITOR_SAMPLE)
})

it('shows Japanese text', async () => {
  await appI18n.changeLanguage('ja')
  render()
  expect(status()).toBe('キー 18個')
  expect(host.querySelector('a.toml-editor-primary')?.textContent).toBe('Playgroundで開く')
})
