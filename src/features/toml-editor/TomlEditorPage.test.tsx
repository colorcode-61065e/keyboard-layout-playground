// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EditorView } from '@codemirror/view'
import { appI18n } from '../../shared/i18n/i18n'
import { readTomlHandoff, tomlHandoffUrl } from '../../shared/tomlHandoff'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { TomlEditorPage } from './TomlEditorPage'
import { PREVIEW_BACKGROUND } from './previewBackground'
import { PAST_TOML_EDITOR_SAMPLES, TOML_EDITOR_SAMPLE } from './sample'

const DRAFT_KEY = 'indivijewel-box:toml-editor-draft'
let host: HTMLDivElement
let root: Root

beforeEach(() => {
  // jsdom has no layout; CodeMirror only measures text when it scrolls the cursor into view.
  Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect ??= () => new DOMRect()
  // The preview's view measures its frame, as browsers do; a test that needs a size stubs its own.
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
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
  expect(host.querySelector('.toml-editor-issues p')?.textContent).toBe('No issues')
  expect(host.querySelectorAll('.toml-editor-issues li')).toHaveLength(0)
})

const grid = () => host.querySelector('.toml-editor-artwork [data-layer="grid"]')
const gridPattern = () => grid()?.querySelector('pattern')
const withEditor = (setting: string) => `version = 1

[editor]
${setting}

[[run]]
start = [0, 0]
keys = ["A"]
`

it('draws the grid behind the preview as the layout asks', () => {
  render()
  // Unset grid_spacing is 0.25u, drawn coarser where it would be too fine to see.
  expect(grid()).not.toBeNull()
  expect(gridPattern()?.getAttribute('x')).toBe('0')
  expect(gridPattern()?.getAttribute('y')).toBe('0')
  const defaultWidth = Number(gridPattern()?.getAttribute('width'))
  expect(defaultWidth % .25).toBe(0)

  type(withEditor('grid_spacing = 1'))
  expect(Number(gridPattern()?.getAttribute('width'))).toBe(1)
  expect(Number(gridPattern()?.getAttribute('width'))).not.toBe(defaultWidth)

  type(withEditor('show_grid = false'))
  expect(grid()).toBeNull()
  expect(host.querySelector('.toml-editor-artwork')).not.toBeNull()
})

it('keeps the grid of the last layout while the text is broken', () => {
  render()
  type(withEditor('grid_spacing = 1'))
  type(withEditor('grid_spacing = 1').replace('["A"]', '["A"'))
  expect(host.querySelector('.toml-editor-artwork')?.hasAttribute('data-stale')).toBe(true)
  expect(Number(gridPattern()?.getAttribute('width'))).toBe(1)
})

it('sizes the grid to the displayed preview and fills the frame', () => {
  const observers: ResizeObserverCallback[] = []
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { observers.push(callback) }
    observe() {}
    disconnect() {}
  })
  try {
    render()
    // A wide, short frame: the keys fit its height and the view box widens to its full width.
    act(() => observers.forEach(callback => callback([{ contentRect: { width: 1000, height: 200 } } as ResizeObserverEntry], {} as ResizeObserver)))
    const svg = host.querySelector('.toml-editor-artwork')!
    const [, , width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number)
    expect(width / height).toBeCloseTo(5)
    const rect = grid()!.querySelector('rect')!
    expect(Number(rect.getAttribute('width'))).toBeCloseTo(width)
    expect(Number(rect.getAttribute('height'))).toBeCloseTo(height)
    // About 144 / 4.7 ≈ 30px per u: 0.25u would be under 10px, so the grid draws every 0.5u.
    expect(Number(gridPattern()?.getAttribute('width'))).toBe(.5)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('keeps the scale and the origin as the first keys are written', () => {
  const observers: ResizeObserverCallback[] = []
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { observers.push(callback) }
    observe() {}
    disconnect() {}
  })
  try {
    render()
    act(() => observers.forEach(callback => callback([{ contentRect: { width: 600, height: 400 } } as ResizeObserverEntry], {} as ResizeObserver)))
    const viewBox = () => host.querySelector('.toml-editor-artwork')!.getAttribute('viewBox')!.split(' ').map(Number)
    for (const keys of ['', '\n[[run]]\nstart = [0, 0]\nkeys = ["A"]\n', '\n[[run]]\nstart = [0, 0]\nkeys = ["A", "B", "C"]\n']) {
      type('version = 1\n' + keys)
      // 1u = 64px, and the origin 16px right and 40px down from the frame's top-left.
      expect(viewBox()).toEqual([-16 / 64, -40 / 64, 600 / 64, 400 / 64])
    }
  } finally {
    vi.unstubAllGlobals()
  }
})

it('passes the frame background to the grid as hex', () => {
  const tokens = readFileSync(resolve(process.cwd(), 'src/styles/design-tokens.css'), 'utf8')
  const canvas = /--ij-color-canvas:\s*(#[0-9a-f]{6})/i.exec(tokens)?.[1]
  expect(canvas?.toUpperCase()).toBe(PREVIEW_BACKGROUND)
})

it('follows the text and keeps the last layout while the text is broken', () => {
  render()
  type('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A", "B", "C"]\n')
  expect(status()).toBe('3 keys')
  type('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A", "B", "C"\n')
  expect(status()).toBe('1 error')
  expect(host.querySelector('.toml-editor-artwork')?.hasAttribute('data-stale')).toBe(true)
  // The last layout that loaded is said in a band at the bottom of the preview.
  expect(host.querySelector('.toml-editor-preview .toml-editor-stale')?.textContent).toMatch(/last layout/)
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

it('does not keep the unedited sample as a draft', () => {
  render()
  act(() => { vi.advanceTimersByTime(200) })
  act(() => root.unmount())
  expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull()

  // Going back to the sample drops a draft that was kept before.
  render()
  type('version = 1\n# edited\n')
  expect(window.localStorage.getItem(DRAFT_KEY)).toBe('version = 1\n# edited\n')
  type(TOML_EDITOR_SAMPLE)
  expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull()
})

it('shows the current sample over a draft that is a past sample', () => {
  expect(PAST_TOML_EDITOR_SAMPLES.length).toBeGreaterThan(0)
  for (const past of PAST_TOML_EDITOR_SAMPLES) {
    window.localStorage.setItem(DRAFT_KEY, past)
    render()
    expect(editor().state.doc.toString()).toBe(TOML_EDITOR_SAMPLE)
    act(() => { vi.advanceTimersByTime(200) })
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull()
    act(() => root.unmount())
  }
  // A past sample that was edited is the writer's own draft.
  window.localStorage.setItem(DRAFT_KEY, PAST_TOML_EDITOR_SAMPLES[0] + '# mine\n')
  render()
  expect(editor().state.doc.toString()).toBe(PAST_TOML_EDITOR_SAMPLES[0] + '# mine\n')
})

it('draws the grid with no keys, from the inset at the default scale', () => {
  render()
  type('version = 1\n')
  expect(status()).toBe('No keys or parts')
  expect(grid()).not.toBeNull()
  expect(host.querySelector('.toml-editor-keys')).toBeNull()
  const [x, y] = host.querySelector('.toml-editor-artwork')!.getAttribute('viewBox')!.split(' ').map(Number)
  expect(x).toBeCloseTo(-16 / 64)
  expect(y).toBeCloseTo(-40 / 64)
  expect(Number(gridPattern()?.getAttribute('width'))).toBe(.25)

  type(withEditor('show_grid = false').replace(/\[\[run\]\][\s\S]*/, ''))
  expect(status()).toBe('No keys or parts')
  expect(grid()).toBeNull()
})

it('draws the default grid when the text has never loaded', () => {
  window.localStorage.setItem(DRAFT_KEY, 'version = 1\n[[run]]\n')
  render()
  expect(status()).toMatch(/error/)
  expect(grid()).not.toBeNull()
  expect(Number(gridPattern()?.getAttribute('width'))).toBe(.25)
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
  expect(host.querySelector('.toml-editor-issues p')?.textContent).toBe('問題はありません')
  expect(host.querySelector('a.toml-editor-primary')?.textContent).toBe('Playgroundで開く')
})
