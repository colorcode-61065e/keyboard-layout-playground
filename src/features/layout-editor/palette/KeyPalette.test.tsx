import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { KeyPalette } from './KeyPalette'
import { createKeyFromPalettePreset, KEY_PALETTE_PRESETS } from './presets'
import { PlacementPreview } from '../placement/PlacementPreview'

it('uses semantic, focusable buttons for twelve keys and three parts, with no new Inspector tab', () => {
  const html = renderToStaticMarkup(<KeyPalette selectedPresetId="1u" cancelPlacement={() => {}} beginPalettePointer={() => {}} handlePresetClick={() => {}} />)
  expect(html.match(/type="button"/g)).toHaveLength(15)
  expect(html.match(/<svg /g)).toHaveLength(15)
  expect(html).toMatch(/role="group" aria-labelledby="([^"]+)"><h3 id="\1">Parts<\/h3>.*aria-label="Place Knob"/)
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
  expect(html).toContain('aria-label="Place 0.84u (16mm)"')
  expect(html).toContain('aria-label="Place ISO Enter"')
  expect(html).not.toContain('role="tab"')
  expect(html).not.toContain('draggable=')
  expect(html).toContain('Drag a key onto the canvas, or choose one and click / tap the canvas.')
  expect(html).not.toContain('palette-cancel')
  expect(html.indexOf('Place 1.00u')).toBeLessThan(html.indexOf('Place 0.84u (16mm)'))
})

it('adds Cancel to layout only during placement without changing the shape-only help contract', () => {
  const html = renderToStaticMarkup(<KeyPalette placementLabel="1.00u" cancelPlacement={() => {}}
    beginPalettePointer={() => {}} handlePresetClick={() => {}} />)
  expect(html).toContain('Placing 1.00u · Esc to cancel')
  expect(html).toContain('class="palette-cancel"')
  expect(html).not.toContain('visibility:hidden')
})

it('shares the artwork renderer with isolated SVG resources across palettes and preview', () => {
  const key = createKeyFromPalettePreset(KEY_PALETTE_PRESETS[2], 'placement-preview', { x: -2, y: 3 })
  key.keycapStyle = { profile: 'JEWEL', baseColor: '#303034', stoneColor: '#8A63A8' }
  const html = renderToStaticMarkup(<><KeyPalette beginPalettePointer={() => {}} handlePresetClick={() => {}} />
    <KeyPalette beginPalettePointer={() => {}} handlePresetClick={() => {}} />
    <svg><PlacementPreview previewKey={key} resourceNamespace="test-placement" /></svg></>)
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1])
  expect(ids.length).toBeGreaterThan(0)
  expect(new Set(ids).size).toBe(ids.length)
  expect(html).toContain('data-layer="placement-preview" pointer-events="none"')
  // Two palettes of fifteen, and the preview.
  expect(html.match(/data-layer="bodies"/g)).toHaveLength(31)
  expect(html.match(/data-layer="legends"/g)).toHaveLength(31)
})

it('renders no preview artifact while idle', () => {
  expect(renderToStaticMarkup(<svg><PlacementPreview resourceNamespace="idle" /></svg>)).toBe('<svg></svg>')
})
