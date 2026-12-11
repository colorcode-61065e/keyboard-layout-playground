import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CODE_HIGHLIGHT_TOKENS } from './codeColors'

// Reads the colours from the design tokens themselves, so a palette change cannot skip this check.
const tokens = readFileSync(new URL('../../styles/design-tokens.css', import.meta.url), 'utf8')
const editor = readFileSync(new URL('./TomlCodeEditor.tsx', import.meta.url), 'utf8')
const value = (name: string) => {
  const match = tokens.match(new RegExp(`--ij-color-${name}:\\s*(#[0-9a-fA-F]{6});`))
  if (!match) throw new Error('missing --ij-color-' + name)
  return match[1]
}

/** WCAG 2.x contrast ratio of two #RRGGBB colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
      .map(channel => channel <= .03928 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
    return .2126 * r + .7152 * g + .0722 * bl
  }
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + .05) / (dark + .05)
}

describe('TOML Editor code colours', () => {
  const inks = [...new Set([...Object.values(CODE_HIGHLIGHT_TOKENS), 'code-ink', 'code-muted'])]
  it.each(inks.flatMap(ink => ['code-bg', 'code-line-active'].map(ground => [ink, ground])))('%s on %s meets 4.5:1', (ink, ground) => {
    expect(contrast(value(ink), value(ground))).toBeGreaterThanOrEqual(4.5)
  })

  it('draws the text on the code surface, with the active line in code-line-active', () => {
    expect(editor).toContain("backgroundColor: 'var(--ij-color-code-bg)', color: 'var(--ij-color-code-ink)'")
    expect(editor).toContain("'.cm-activeLine': { backgroundColor: 'var(--ij-color-code-line-active)' }")
  })

  it('draws a thin scrollbar in code-muted on a transparent track', () => {
    expect(editor).toContain("scrollbarColor: 'var(--ij-color-code-muted) transparent'")
    expect(editor).toContain("scrollbarWidth: 'thin'")
  })

  it('never sets comments in italics', () => {
    expect(editor).not.toMatch(/fontStyle:\s*'italic'/)
  })
})
