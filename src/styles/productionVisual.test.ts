import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const css = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const rule = (source: string, selector: string) => [...source.matchAll(/([^{}]+)\{([^{}]+)\}/g)]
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
  expect(viewport).toMatch(/@container \(min-width: 520px\)\s*\{\s*\.hud-transform \{ top: 10px;/)
  expect(viewport).toContain('.hud-transform { top: 60px;')
  expect(rule(viewport, '.transform-mode-controls')).toContain('gap: 0')
  expect(rule(viewport, '.transform-mode-controls button:last-child')).toContain('margin-left: -1px')
  expect(rule(viewport, '.transform-mode-controls button:focus-visible')).toContain('z-index: 2')
  expect(rule(viewport, '.canvas-hud')).toContain('pointer-events: none')
  expect(rule(viewport, '.hud-transform > *')).toContain('pointer-events: auto')
})
