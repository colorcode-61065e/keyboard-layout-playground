import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Reads the colours from the stylesheets themselves, so a palette change cannot skip this check.
const guide = readFileSync(new URL('./tomlGuide.css', import.meta.url), 'utf8')
const tokens = readFileSync(new URL('../../styles/design-tokens.css', import.meta.url), 'utf8')

/** Colour variables of every rule whose selector is exactly `selector`. */
function variables(css: string, selector: string): Record<string, string> {
  const rules = [...css.matchAll(/(^|\n)([^{}\n]+)\{([^}]*)\}/g)].filter(match => match[2].trim() === selector)
  if (rules.length === 0) throw new Error('missing ' + selector)
  return Object.fromEntries(rules.flatMap(rule => [...rule[3].matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)])
    .map(match => [match[1], match[2]]))
}

/** WCAG 2.x contrast ratio of two #RRGGBB colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
      .map(value => value <= .03928 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
    return .2126 * r + .7152 * g + .0722 * bl
  }
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + .05) / (dark + .05)
}

const CODE = ['code-table', 'code-key', 'code-string', 'code-number', 'code-punctuation', 'code-comment']

describe('Sandbox TOML guide code colours', () => {
  const dark = variables(guide, '.toml-guide-dark')
  const light = variables(guide, '.toml-guide-page')
  const design = variables(tokens, ':root')

  it.each([...CODE, 'dark-text', 'dark-muted', 'dark-button', 'dark-error'].flatMap(name =>
    ['dark-background', 'dark-header'].map(ground => [name, ground])))('dark block %s on %s meets 4.5:1', (name, ground) => {
    expect(contrast(dark['toml-guide-' + name], dark['toml-guide-' + ground])).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps selected text readable on the dark blocks', () => {
    expect(contrast(dark['toml-guide-dark-selection-text'], dark['toml-guide-dark-selection'])).toBeGreaterThanOrEqual(4.5)
  })

  it.each(CODE)('inline %s on the light code background meets 4.5:1', name => {
    expect(contrast(light['toml-guide-' + name], design['ij-color-surface-subtle'])).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps the Error label readable', () => {
    expect(contrast(design['ij-color-inverse-text'], design['ij-color-danger'])).toBeGreaterThanOrEqual(4.5)
  })

  it('never sets comments in italics', () => {
    expect(guide).not.toMatch(/\.toml-guide-token-comment[^}]*italic/)
  })
})
