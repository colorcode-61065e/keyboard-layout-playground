import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const css = readFileSync('src/features/layout-editor/inspector/inspectorFields.css', 'utf8')

it('draws every detail field in the filled form: a fill and only a bottom line', () => {
  const field = css.match(/\.key-inspector\.key-inspector-sheet :is\(\.inspector-field, \.entity-search\) :is\(input, textarea\) \{([^}]*)\}/)![1]
  expect(field).toContain('border: 0;')
  expect(field).toContain('border-bottom: 1px solid var(--ij-color-border-strong);')
  expect(field).toContain('background: var(--ij-color-surface-subtle);')
  expect(css).toContain(':is(input, textarea):focus { border-bottom: 2px solid var(--ij-color-focus); }')
})

it('gives several-line fields no resize grip, growing with their lines', () => {
  expect(css).toMatch(/\.inspector-field textarea \{[^}]*resize: none;[^}]*field-sizing: content;/)
})
