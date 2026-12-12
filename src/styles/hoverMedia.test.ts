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
