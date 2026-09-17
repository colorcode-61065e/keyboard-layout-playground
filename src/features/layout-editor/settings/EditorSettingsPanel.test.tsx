import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { KeyInspector } from '../inspector/KeyInspector'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { createSettingsShowcaseLayout } from './showcaseFixtures'
import { EditorSettingsContent } from './EditorSettingsPanel'
import { SETTINGS_SECTIONS, settingsSummary } from './settingsNavigation'
import { MultiKeyPropertyEditor } from '../inspector/MultiKeyPropertyEditor'
import { MarqueeOverlay } from '../selection/MarqueeOverlay'

it('renders Settings as a semantic third tab with four overview buttons and no detail controls', () => {
  const html = renderToStaticMarkup(<KeyInspector layout={createSettingsShowcaseLayout()} selection={{ selectedKeyIds: [] }} issues={[]}
    interactionActive={false} commit={() => 'noop'} commitDocument={() => 'noop'} setSelection={vi.fn()}
    initialTab="settings" fontPreference={{ presetId: 'starlight', onChange: vi.fn() }} />)
  expect(html.match(/role="tab"/g)).toHaveLength(3)
  expect(html).toMatch(/role="tab"[^>]+aria-selected="true"[^>]*>Settings/)
  expect(html.match(/aria-label="Open Settings /g)).toHaveLength(4)
  expect(html).toContain('Starlight · 白光明朝')
  expect(html).toContain('0.25 × 0.25 u')
  expect(html).not.toContain('<input')
  expect(html).not.toContain('<select')
})
it.each(SETTINGS_SECTIONS)('shows only $label detail and a semantic Back control', ({ id }) => {
  const html = renderToStaticMarkup(<EditorSettingsContent view={id} navigate={vi.fn()}
    layout={createSettingsShowcaseLayout()} disabled={false} commit={() => 'noop'}
    fontPreference={{ presetId: 'starlight', onChange: vi.fn() }} />)
  expect(html.includes('aria-label="Back to Settings"')).toBe(true)
  expect(html.match(/<section>/g)).toHaveLength(1)
  if (id === 'legend-font') {
    expect(html.match(/type="radio"/g)).toHaveLength(8)
    expect(html.includes('checked="" value="starlight"')).toBe(true)
  } else expect(html).not.toContain('type="radio"')
  expect(html.includes('Measurement unit')).toBe(id === 'grid-units')
  expect(html.includes('Snap mode')).toBe(id === 'snap')
  expect(html.includes('Group opacity')).toBe(id === 'display')
})
it('locks Formal details during gestures while leaving the Display Preference independently usable', () => {
  const html = SETTINGS_SECTIONS.map(({id}) => renderToStaticMarkup(<EditorSettingsContent view={id} navigate={vi.fn()}
    layout={createSettingsShowcaseLayout()} disabled commit={() => 'noop'}
    fontPreference={{ presetId: 'neutral', onChange: vi.fn() }} />)).join('')
  expect(html.match(/disabled=""/g)).toHaveLength(7)
  expect(html).not.toMatch(/type="radio"[^>]*disabled/)
})
it('derives updated summaries from current values, including mm and font preference, without writing Formal values', () => {
  const layout = createSettingsShowcaseLayout()
  layout.editor.measurementUnit = 'mm'
  layout.editor.gridSpacing = { x: 18 / 19.05, y: 17 / 19.05 }
  layout.editor.showGrid = false
  layout.editor.groupOpacity = .7
  layout.editor.snapMode = 'relative-grid'
  const before = structuredClone(layout)
  expect(settingsSummary(layout, 'grid-units')).toBe('18 × 17 mm')
  expect(settingsSummary(layout, 'display')).toBe('Grid off · Groups on · 70%')
  expect(settingsSummary(layout, 'snap')).toBe('Relative grid')
  expect(settingsSummary(layout, 'legend-font', { presetId: 'pixel', onChange: vi.fn() })).toBe('Pixel · BestTen CRT')
  expect(layout).toEqual(before)
})
it('uses size 5 except in the isolated 1..5 size row and widens every multi-character key', () => {
  const layout = createSettingsShowcaseLayout()
  expect(validateKeyboardLayout(layout).filter(issue => issue.severity === 'error')).toEqual([])
  const texts = layout.keys.flatMap(key => Object.values(key.legend.text))
  for (const text of ['A', 'Q', '1', '1 !', 'Esc', 'Tab', 'Shift', 'Ctrl', 'Fn', 'Enter', 'Backspace', '英数', 'かな', '無変換', '変換', '半角/全角', '← ↑ → ↓', '☆', '♡', 'Num\nLock']) expect(texts).toContain(text)
  for (const key of layout.keys) {
    if (key.id.startsWith('size-')) expect(key.legend.defaultSize).toBe(Number(key.id.slice(5)))
    else expect(key.legend.defaultSize).toBe(5)
    if (Object.values(key.legend.text).some(text => text && [...text].length > 1)) expect(key.shape.primary.width).toBeGreaterThanOrEqual(1.25)
  }
  for (const width of [.84, .89, 1]) expect(layout.keys.some(key => key.shape.primary.width === width)).toBe(true)
  expect(layout.keys.some(key => key.rotation !== 0)).toBe(true)
  expect(layout.keys.some(key => key.shape.secondary !== undefined)).toBe(true)
  expect(layout.keys.some(key => key.keycapStyle.profile === 'JEWEL')).toBe(true)
})
it('renders Mixed bulk input empty and an explicit Apply without collapsing raw undefined to 3', () => {
  const keys = createSettingsShowcaseLayout().keys.slice(0, 2)
  delete keys[0].legend.defaultSize
  const html = renderToStaticMarkup(<MultiKeyPropertyEditor view="legend" unit="u" keys={keys} disabled={false} commit={() => 'noop'} />)
  expect(html).toContain('placeholder="Mixed"')
  expect(html).toContain('Apply Default Size')
  expect(html).toContain('Position color and size overrides are kept')
})
it('draws a noninteractive Editor-only marquee with screen-constant stroke', () => {
  const bounds = { minX: -1, minY: -2, maxX: 3, maxY: 4 }
  const html = renderToStaticMarkup(<MarqueeOverlay bounds={bounds} pixelsPerU={128} />)
  expect(html).toContain('pointer-events="none"')
  expect(html).toContain('width="4" height="6"')
  expect(html).toContain('stroke-width="0.015625"')
  expect(renderToStaticMarkup(<MarqueeOverlay pixelsPerU={64} />)).toBe('')
})
