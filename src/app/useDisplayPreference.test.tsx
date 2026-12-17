import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { useDisplayPreference } from './useDisplayPreference'
import { createInitialLayout } from '../features/layout-editor/editor/initialLayout'
import { EditorViewport } from '../features/layout-editor/viewport/EditorViewport'
import { legendFontRenderSpec, resolveLegendFontPreset } from '../shared/legend-fonts/registry'
import type { LegendFontPresetId } from '../shared/legend-fonts/registry'
import { LEGEND_FONT_STORAGE_KEY } from './displayPreference'

afterEach(() => vi.unstubAllGlobals())

const layout = createInitialLayout()
function Probe({ requested }: { requested?: LegendFontPresetId }) {
  const preference = useDisplayPreference()
  // SSR's render-phase update exercises the actual hook without adding a DOM test dependency.
  if (requested && requested !== preference.presetId) preference.onChange(requested)
  return <EditorViewport layout={layout} showInspector showMoveStatus initialInspectorTab="settings"
    fontPreference={preference} legendFont={legendFontRenderSpec(resolveLegendFontPreset(preference.presetId))} />
}
it('keeps the real Editor usable with a changed session preference after storage write failure', () => {
  const before = structuredClone(layout)
  const setItem = vi.fn(() => { throw Error('QuotaExceededError') })
  vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem } })
  const html = renderToStaticMarkup(<Probe requested="starlight" />)
  expect(setItem).toHaveBeenCalledWith(LEGEND_FONT_STORAGE_KEY, 'starlight')
  expect(html).toContain('<span class="selection-row-summary">Starlight</span>')
  expect(html).toContain('font-weight="600"')
  expect(html).toContain('History: 0 undo / 0 redo')
  expect(html).toContain('<strong>Grid &amp; Units</strong>')
  expect(layout).toEqual(before)
})
it('initializes the real hook to neutral when accessing storage throws', () => {
  vi.stubGlobal('window', Object.defineProperty({}, 'localStorage', { get: () => { throw Error('SecurityError') } }))
  const html = renderToStaticMarkup(<Probe />)
  expect(html).toContain('<span class="selection-row-summary">Neutral</span>')
  expect(html).toContain('Legend Noto Sans JP')
})
it('restores a valid stored preset into the real Editor without History', () => {
  vi.stubGlobal('window', { localStorage: { getItem: () => 'pixel', setItem: vi.fn() } })
  const html = renderToStaticMarkup(<Probe />)
  expect(html).toContain('<span class="selection-row-summary">Pixel</span>')
  expect(html).toContain('Legend BestTen CRT')
  expect(html).toContain('History: 0 undo / 0 redo')
})

it.each([
  ['kawaii', 'Legend Nikumaru', 800], ['pixel', 'Legend BestTen CRT', 700],
  ['electric', 'Legend 851 Gochikakutto', 400],
  ['rounded', 'Legend Noto Sans JP', 400], ['retro-kawaii', 'Legend Noto Sans JP', 400],
] as const)('resolves saved %s into the candidate set without document changes', (id, family, weight) => {
  vi.stubGlobal('window', { localStorage: { getItem: () => id, setItem: vi.fn() } })
  const before = structuredClone(layout)
  const html = renderToStaticMarkup(<Probe />)
  expect(html).toContain(family)
  expect(html).toContain('font-weight="' + weight + '"')
  expect(html).toContain('History: 0 undo / 0 redo')
  expect(layout).toEqual(before)
})

it('draws a saved Neo Retro preference in Neutral, quietly and without rewriting it, while Neo Retro is not offered', () => {
  const setItem = vi.fn()
  vi.stubGlobal('window', { localStorage: { getItem: () => 'neo-retro', setItem } })
  const before = structuredClone(layout)
  const html = renderToStaticMarkup(<Probe />)
  expect(html).toContain('Legend Noto Sans JP')
  expect(html).toContain('font-weight="400"')
  expect(html).toContain('<span class="selection-row-summary">Neutral</span>')
  expect(html).not.toContain('Kaisotai')
  expect(setItem).not.toHaveBeenCalled()
  expect(layout).toEqual(before)
})
