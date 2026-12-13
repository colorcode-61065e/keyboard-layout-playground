import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/** CSS used only by the development showcases, which keep their own hover rules. */
const DEVELOPMENT_ONLY = ['visualDesignShowcase.css', 'accentPaletteComparison.css']

function cssFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory()
    ? cssFiles(join(directory, entry.name))
    : entry.name.endsWith('.css') && !DEVELOPMENT_ONLY.includes(entry.name) ? [join(directory, entry.name)] : [])
}

/** Every rule whose selector has :hover and is not inside @media (hover: hover), as file:line selector. */
function hoverRulesOutsideHoverMedia(file: string): string[] {
  const source = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\n]/g, ' '))
  const found: string[] = []
  const open: string[] = []
  let start = 0
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (char === '{') {
      const selector = source.slice(start, index).trim()
      if (/:hover/.test(selector) && !selector.startsWith('@') && !open.some(prelude => /@media[^{]*\(hover:\s*hover\)/.test(prelude))) {
        found.push(`${file}:${source.slice(0, index).split('\n').length} ${selector.replace(/\s+/g, ' ')}`)
      }
      open.push(selector)
      start = index + 1
    } else if (char === '}') { open.pop(); start = index + 1 } else if (char === ';') start = index + 1
  }
  return found
}

it('changes color, fill or shadow on hover only where a pointer can hover, so a tap never leaves it behind', () => {
  const files = cssFiles('src')
  expect(files.length).toBeGreaterThan(20)
  expect(files.flatMap(hoverRulesOutsideHoverMedia)).toEqual([])
})

it('draws the dialog and color picker fields in the filled form, with the generated output as text', () => {
  const io = readFileSync('src/features/layout-editor/io/io.css', 'utf8')
  const picker = readFileSync('src/features/layout-editor/inspector/colorPicker.css', 'utf8')
  for (const source of [io, picker]) {
    expect(source).toMatch(/border: 0;\s*border-bottom: 1px solid var\(--ij-color-border-strong\);[^}]*background: var\(--ij-color-surface-subtle\);/)
    expect(source).toContain(':focus { border-bottom: 2px solid var(--ij-color-focus); }')
    expect(source).toContain('[aria-invalid="true"] { border-bottom: 2px solid var(--ij-color-danger); }')
  }
  // The focus and error states must outrank the base rule, so they repeat its selector.
  expect(io).toContain(':not([type="file"]), textarea:not([readonly])):focus { border-bottom: 2px solid var(--ij-color-focus); }')
  expect(io).toContain(':not([type="file"]), textarea:not([readonly]))[aria-invalid="true"] { border-bottom: 2px solid var(--ij-color-danger); }')
  expect(io).toMatch(/\.io-export-output textarea\[readonly\] \{[^}]*border: 0;[^}]*font-family: var\(--ij-font-mono\);/)
})
