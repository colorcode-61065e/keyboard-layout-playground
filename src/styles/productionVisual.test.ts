import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const css = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const rule = (source: string, selector: string) => [...source.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]+)\}/g)]
  .filter(([, selectors]) => selectors.split(',').some(item => item.trim() === selector)).at(-1)?.[2]

it('keeps legacy interaction colors out of Production chrome while preserving semantic roles', () => {
  const files = [
    '../App.css', '../index.css',
    '../features/layout-editor/viewport/viewport.css',
    '../features/layout-editor/palette/palette.css',
    '../features/layout-editor/templates/templates.css',
    '../features/layout-editor/settings/settings.css',
    '../features/layout-editor/io/io.css',
    '../features/layout-editor/lifecycle/lifecycle.css',
  ]
  const production = files.map(css).join('\n')
  expect(production).not.toMatch(/#(?:4f7fff|294eae|edf2ff|315db9|5261a8|647fc5|67449a|554079|533279|645195)\b/i)
  expect(production).not.toMatch(/#(?:fbfafc|faf8fd|f5f3f8|f0eef3)\b/i)
  for (const token of ['accent', 'accent-soft', 'accent-text', 'focus', 'warning', 'warning-soft',
    'danger', 'danger-soft', 'surface', 'surface-subtle', 'border', 'border-strong']) {
    expect(production).toContain(`var(--ij-color-${token})`)
  }
  expect(css('../features/layout-editor/viewport/viewport.css')).toContain('border-bottom-color: var(--ij-color-accent)')
  expect(css('../features/layout-editor/io/io.css')).toContain('background: var(--ij-color-accent-hover)')
})

it('assigns selected, focus, warning, and danger tokens to their Production controls', () => {
  const palette = css('../features/layout-editor/palette/palette.css')
  const templates = css('../features/layout-editor/templates/templates.css')
  const viewport = css('../features/layout-editor/viewport/viewport.css')
  const settings = css('../features/layout-editor/settings/settings.css')
  const io = css('../features/layout-editor/io/io.css')
  for (const [source, selector, tokens] of [
    [palette, '.key-palette-preset[aria-pressed="true"]', ['accent', 'accent-soft', 'accent-text']],
    [templates, '.layout-template-tabs button[aria-selected="true"]', ['accent', 'accent-soft', 'accent-text']],
    [templates, '.layout-template-card:has(input:checked)', ['accent', 'accent-soft', 'accent-text']],
    [viewport, '.canvas-hud button[aria-pressed="true"]', ['accent', 'accent-soft', 'accent-text']],
    [viewport, '.key-inspector .inspector-tabs button[aria-selected="true"]', ['accent', 'accent-text']],
    [viewport, '.legend-position-picker button[aria-pressed="true"]', ['accent', 'accent-soft', 'accent-text']],
    [viewport, '.entity-color-presets button[aria-pressed="true"]', ['accent', 'accent-soft']],
    [settings, '.legend-font-choice:has(input:checked)', ['accent', 'accent-soft']],
    [io, '.io-loss-confirmation', ['warning-border', 'warning-soft', 'warning']],
    [io, '.io-export-blocked', ['danger-border', 'danger-soft', 'danger']],
  ] as const) {
    const declarations = rule(source, selector)
    expect(declarations, selector).toBeDefined()
    for (const token of tokens) expect(declarations, selector).toContain(`var(--ij-color-${token})`)
  }
  expect(rule(viewport, '.key-inspector .inspector-tabs button[aria-selected="true"]')).toContain('background: transparent')
  expect(rule(viewport, '.canvas-hud button:focus-visible')).toContain('outline: 3px solid var(--ij-color-focus)')
  expect(rule(io, '.document-dialog :focus-visible')).toContain('outline: 3px solid var(--ij-color-focus)')
  expect(rule(palette, '.key-palette-preset:hover:not(:disabled):not([aria-pressed="true"])')).toContain('var(--ij-color-surface-subtle)')
  expect(rule(palette, '.key-palette-preset[aria-pressed="true"]')).toContain('var(--ij-color-accent-soft)')
})

it('uses a joined Transform segment and Canvas-width top-row fallback without changing HUD ownership', () => {
  const viewport = css('../features/layout-editor/viewport/viewport.css')
  expect(rule(viewport, '.canvas-region')).toContain('container-type: inline-size')
  expect(viewport).toMatch(/@container \(min-width: 342px\)\s*\{\s*\.hud-transform \{ top: 10px;/)
  expect(viewport.match(/@container \(min-width: 342px\)/g)).toHaveLength(1)
  expect(viewport).toContain('.hud-transform { top: 60px;')
  expect(rule(viewport, '.transform-mode-controls')).toContain('gap: 0')
  expect(rule(viewport, '.transform-mode-controls')).toContain('grid-template-columns: repeat(2, minmax(max-content, 1fr))')
  expect(rule(viewport, '.transform-mode-controls button:last-child')).toContain('margin-left: -1px')
  expect(rule(viewport, '.transform-mode-controls button:focus-visible')).toContain('z-index: 2')
  expect(viewport).toContain('.canvas-hud { position: absolute; inset: 0; z-index: 1; pointer-events: none; }')
  expect(rule(viewport, '.hud-transform > *')).toContain('pointer-events: auto')
  expect(viewport).toContain('@container (min-width: 360px) and (width < 400px)')
  expect(viewport).toContain('.hud-transform[data-selection-kind="single"] .transform-mode-controls button { min-width: 76px; }')
})

it('limits 40px HUD chrome to mobile portrait while keeping precision controls at 44px', () => {
  const viewport = css('../features/layout-editor/viewport/viewport.css')
  expect(viewport).toContain('@media (orientation: portrait) and (max-width: 600px)')
  expect(viewport).toContain('--hud-compact-control-size: 40px')
  expect(rule(viewport, '.canvas-hud button')).toContain('min-height: 44px')
  expect(rule(viewport, '.hud-fine-close')).toContain('min-height: 44px')
  expect(viewport).toContain('.hud-fine-panel :is(.numeric-resize-controls, .numeric-rotation-controls) input { width: 64px; min-height: 44px; }')
  expect(rule(viewport, '.hud-fine-panel .anchor-picker button')).toContain('min-height: 36px')
  expect(viewport).toContain('.transform-mode-controls button::after { position: absolute; inset: -2px 0;')
  expect(rule(viewport, '.transform-mode-label-compact')).toContain('display: none')
  const narrowCanvas = viewport.slice(viewport.indexOf('@container (width < 460px)'))
  expect(narrowCanvas).toContain('.hud-transform[data-selection-kind="multi"] .transform-mode-label-full { display: none; }')
  expect(narrowCanvas).toContain('.hud-transform[data-selection-kind="multi"] .transform-mode-label-compact { display: flex;')
  expect(narrowCanvas).toContain('.hud-transform[data-selection-kind="multi"] .transform-mode-controls button { min-width: 70px;')
  expect(viewport.indexOf('@container (width < 460px)')).toBeLessThan(viewport.indexOf('@media (orientation: portrait) and (max-width: 600px)'))
  expect(viewport).toContain('.hud-fine-panel:has(.numeric-resize-controls) .hud-fine-close { position: static;')
  expect(viewport).toContain('.hud-fine-panel .numeric-rotation-row > button { margin-left: auto; }')
})

it('keeps shared ColorField, Settings arrows, Legend Move, and Group action layout roles', () => {
  const viewport = css('../features/layout-editor/viewport/viewport.css')
  const settings = css('../features/layout-editor/settings/settings.css')
  const lifecycle = css('../features/layout-editor/lifecycle/lifecycle.css')
  const picker = css('../features/layout-editor/inspector/colorPicker.css')
  expect(viewport).toContain('grid-template-columns: minmax(0, 1fr) var(--color-control-size)')
  expect(rule(picker, '.inspector-color-picker')).toContain('aspect-ratio: 1')
  expect(rule(picker, '.color-picker-swatch')).toContain('inset: 3px')
  expect(rule(viewport, '.color-text-control')).toContain('display: contents')
  expect(rule(viewport, '.legend-move-controls')).toContain('gap: 10px')
  expect(rule(settings, '.settings-root .selection-overview-row')).toContain('20px')
  expect(rule(settings, '.settings-root .settings-row-arrow')).toContain('justify-self: end')
  expect(rule(lifecycle, '.lifecycle-group-actions')).toContain('repeat(2, minmax(0, 1fr))')
  expect(rule(viewport, '.entity-details .entity-group-delete-button')).toContain('calc((100% - 6px) / 2)')
  expect(rule(viewport, '.editor-utility-trailing')).toContain('margin-left: auto')
})

it('styles the language select in production CSS with tokens, not only in the development App.css', () => {
  const select = rule(css('../shared/i18n/languageSelect.css'), '.app-language-select select')
  expect(select).toContain('font: inherit')
  expect(select).toContain('border-radius: var(--ij-radius-control)')
  expect(select).toContain('border: 1px solid var(--ij-color-border-strong)')
  expect(select).toContain('background: var(--ij-color-surface)')
  expect(rule(css('../shared/i18n/languageSelect.css'), '.app-language-select select:focus-visible'))
    .toContain('outline: 3px solid var(--ij-color-focus)')
  expect(readFileSync(new URL('../shared/i18n/LanguageSelect.tsx', import.meta.url), 'utf8')).toContain("import './languageSelect.css'")
})

it('colours running-text links with the link token without overriding styled links', () => {
  const index = css('../index.css')
  expect(rule(index, ':where(a)')).toContain('color: var(--ij-color-link)')
  expect(rule(index, ':where(a):visited')).toContain('color: var(--ij-color-link)')
  expect(rule(index, ':where(a):focus-visible')).toContain('outline: 3px solid var(--ij-color-focus)')
})

it('sets guide emphasis in bold, loading Noto Sans JP 700 only with the deferred Japanese faces', () => {
  const guide = css('../features/toml-guide/tomlGuide.css')
  expect(rule(guide, '.toml-guide-page strong')).toContain('font-weight: 700')
  expect(rule(guide, '.toml-guide-page strong')).not.toContain('color')
  expect(css('./fonts-ja.css')).toContain("@fontsource/noto-sans-jp/700.css")
  expect(css('../index.css')).not.toContain('noto-sans-jp')
})

it('uses a true hue spectrum while retaining Purple keyboard focus', () => {
  const picker = css('../features/layout-editor/inspector/colorPicker.css')
  // The hue slider is the shared slider drawn on this ramp; its focus ring is the slider's own.
  const track = rule(picker, '.color-picker-hue')
  expect(track).toContain('--color-picker-hue-ramp: linear-gradient(to right')
  for (const hue of [0, 60, 120, 180, 240, 300, 360]) expect(track).toContain(`hsl(${hue} 100% 50%)`)
  expect(track).not.toContain('var(--ij-color-accent)')
  expect(rule(css('../shared/ui/slider.css'), '.slider-input:focus-visible + .slider-track .slider-thumb')).toContain('var(--ij-color-focus)')
})
