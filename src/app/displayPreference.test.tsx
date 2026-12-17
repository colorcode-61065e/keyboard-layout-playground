import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { LEGEND_FONT_STORAGE_KEY, readLegendFontPreference, writeLegendFontPreference } from './displayPreference'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { createInitialLayout } from '../features/layout-editor/editor/initialLayout'
import { useDisplayPreference } from './useDisplayPreference'
vi.mock('./useDisplayPreference', () => ({ useDisplayPreference: vi.fn() }))

describe('Display Preference storage and document boundary', () => {
  it.each([null, '', 'bogus', 'rounded', 'retro-kawaii', 'null', '{"preset":"pixel"}'])('restores neutral for %s', value => {
    expect(readLegendFontPreference(() => ({ getItem: () => value, setItem: vi.fn() }))).toBe('neutral')
  })
  it('restores valid values with the stable key', () => {
    const getItem = vi.fn(() => 'pixel')
    expect(readLegendFontPreference(() => ({ getItem, setItem: vi.fn() }))).toBe('pixel')
    expect(getItem).toHaveBeenCalledWith(LEGEND_FONT_STORAGE_KEY)
  })
  it('does not rewrite a stored Neo Retro preference while resolving it for the current deployment', () => {
    const setItem = vi.fn()
    expect(readLegendFontPreference(() => ({ getItem: () => 'neo-retro', setItem }))).toBe('neutral')
    expect(setItem).not.toHaveBeenCalled()
  })
  it('handles both storage access and method errors', () => {
    const denied = () => { throw Error('SecurityError') }
    expect(readLegendFontPreference(denied)).toBe('neutral')
    expect(readLegendFontPreference(() => ({ getItem: denied, setItem: denied }))).toBe('neutral')
    expect(writeLegendFontPreference('starlight', denied)).toBe(false)
    expect(writeLegendFontPreference('pixel', () => ({ getItem: denied, setItem: denied }))).toBe(false)
  })
  it('persists only the ID and still renders Editor with the session preference when persistence fails', () => {
    const setItem = vi.fn()
    expect(writeLegendFontPreference('gothic', () => ({ getItem: () => null, setItem }))).toBe(true)
    expect(setItem).toHaveBeenCalledWith(LEGEND_FONT_STORAGE_KEY, 'gothic')
    expect(writeLegendFontPreference('starlight', () => { throw Error('QuotaExceededError') })).toBe(false)
    const layout = createInitialLayout()
    const before = structuredClone(layout)
    vi.mocked(useDisplayPreference).mockReturnValue({ presetId: 'starlight', onChange: vi.fn() })
    const output = renderToStaticMarkup(<DisplayPreferenceEditor layout={layout} initialInspectorTab="settings" />)
    expect(output).toContain('Legend Hakkou Mincho')
    expect(output).toContain('font-weight="600"')
    expect(output).toContain('aria-label="Undo" disabled=""')
    expect(output).not.toContain('History: 0 undo / 0 redo')
    expect(output).toContain('<strong>Grid &amp; Units</strong>')
    expect(layout).toEqual(before)
    expect(JSON.stringify(layout)).not.toContain('legendFontPreset')
  })
  it('changes only Artwork font, retaining Formal data and empty History', () => {
    const layout = createInitialLayout()
    const snapshot = structuredClone(layout)
    for (const presetId of ['neutral', 'kawaii', 'starlight'] as const) {
      vi.mocked(useDisplayPreference).mockReturnValue({ presetId, onChange: vi.fn() })
      const output = renderToStaticMarkup(<DisplayPreferenceEditor layout={layout} />)
      expect(output).toContain('aria-label="Undo" disabled=""')
      expect(output).not.toContain('History: 0 undo / 0 redo')
      expect(layout).toEqual(snapshot)
    }
  })
})
