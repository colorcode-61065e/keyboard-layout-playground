// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { appI18n } from '../../../shared/i18n/i18n'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { EditorViewport } from '../viewport/EditorViewport'
import { matrix } from '../viewport/testSvg'

let host: HTMLDivElement
let root: Root
let observers: Array<{ callback: ResizeObserverCallback; target?: Element }>

function fixture() {
  const layout = createDefaultLayout({ name: 'Multi-select mode' })
  layout.keys = [createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
  return layout
}

async function measure() {
  await act(async () => observers.forEach(observer => observer.target && observer.callback([
    { contentRect: { width: 800, height: 400 } } as ResizeObserverEntry,
  ], {} as ResizeObserver)))
}

beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  observers = []
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class {
    entry: { callback: ResizeObserverCallback; target?: Element }
    constructor(callback: ResizeObserverCallback) { this.entry = { callback }; observers.push(this.entry) }
    observe(target: Element) { this.entry.target = target }
    disconnect() { this.entry.target = undefined }
  })
  Object.assign(SVGSVGElement.prototype, {
    getScreenCTM: () => matrix(64, 0, 0, 64, 0, 0),
    createSVGPoint: () => ({ x: 0, y: 0, matrixTransform(m: ReturnType<typeof matrix>) {
      return { x: m.a * this.x + m.c * this.y + m.e, y: m.b * this.x + m.d * this.y + m.f }
    } }),
  })
})

afterEach(async () => {
  await act(async () => root.unmount())
  await appI18n.changeLanguage('en')
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('is Editor-only, locale/history stable, and resets only when the Document session is replaced', async () => {
  const sessionA = {}
  const layout = fixture()
  await act(async () => root.render(<EditorViewport key="editor" layout={layout} documentSession={sessionA}
    initialSelection={{ selectedKeyIds: ['a'], activeKeyId: 'a' }} showLifecycleStatus showMoveStatus showInspector />))
  await measure()
  const toggle = () => host.querySelector<HTMLButtonElement>('.phone-canvas-tools button[aria-describedby]')!
  const diagnostics = () => host.querySelector('[aria-label="Lifecycle diagnostics"]')!.textContent!
  const moveStatus = () => host.querySelector('[aria-label="Move status"]')!.textContent!
  expect(toggle().getAttribute('aria-pressed')).toBe('false')
  expect(diagnostics()).toContain('Committed document revision: 0')
  expect(moveStatus()).toContain('History: 0 undo / 0 redo')

  await act(async () => toggle().click())
  expect(toggle().getAttribute('aria-pressed')).toBe('true')
  expect(diagnostics()).toContain('Committed document revision: 0')
  expect(moveStatus()).toContain('History: 0 undo / 0 redo')

  await act(async () => { await appI18n.changeLanguage('ja') })
  expect(toggle().getAttribute('aria-pressed')).toBe('true')
  expect(toggle().getAttribute('aria-label')).toBe('複数選択')

  const duplicate = [...host.querySelectorAll<HTMLButtonElement>('.editor-detail-card button')].find(button => button.getAttribute('aria-label') === 'キーを複製')!
  await act(async () => duplicate.click())
  const undo = host.querySelector<HTMLButtonElement>('button[aria-label="元に戻す"]')!
  expect(undo.disabled).toBe(false)
  await act(async () => undo.click())
  expect(toggle().getAttribute('aria-pressed')).toBe('true')

  const sessionB = {}
  await act(async () => root.render(<EditorViewport key="editor" layout={fixture()} documentSession={sessionB}
    initialSelection={{ selectedKeyIds: ['a'], activeKeyId: 'a' }} showLifecycleStatus showMoveStatus showInspector />))
  await measure()
  expect(toggle().getAttribute('aria-pressed')).toBe('false')
})
