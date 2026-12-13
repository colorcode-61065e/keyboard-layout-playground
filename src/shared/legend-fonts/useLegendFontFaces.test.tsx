// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { resolveLegendFontPreset } from './registry'
import type { LegendFontPresetId } from './registry'
import { useLegendFontFaces } from './useLegendFontFaces'

const loaded = vi.hoisted(() => [] as string[])
vi.mock('./slices', () => ({ loadLegendFontFaces: (preset: { id: string }) => { loaded.push(preset.id); return Promise.resolve() } }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Probe({ id }: { id: LegendFontPresetId }) {
  useLegendFontFaces(resolveLegendFontPreset(id))
  return null
}
afterEach(() => { loaded.length = 0 })

it('loads a saved preset other than Neutral when the page opens, and a preset when it is chosen', () => {
  const root = createRoot(document.createElement('div'))
  act(() => root.render(<Probe id="modern" />))
  expect(loaded).toEqual(['modern'])
  act(() => root.render(<Probe id="modern" />))
  expect(loaded).toEqual(['modern'])
  act(() => root.render(<Probe id="pixel" />))
  expect(loaded).toEqual(['modern', 'pixel'])
  act(() => root.unmount())
})

it('leaves Neutral to the load after the first paint', () => {
  const root = createRoot(document.createElement('div'))
  act(() => root.render(<Probe id="neutral" />))
  expect(loaded).toEqual([])
  act(() => root.unmount())
})
