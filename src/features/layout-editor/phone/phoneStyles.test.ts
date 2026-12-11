import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const css = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
/** Every declaration given to `selector`, across all rules that name it. */
const rule = (source: string, selector: string) => [...source.matchAll(/([^{}]+)\{([^{}]+)\}/g)]
  .filter(([, selectors]) => selectors.split(',').some(item => item.trim() === selector)).map(match => match[2]).join(';')
const phone = css('./phone.css')
const shared = css('../../../shared/ui/mobile.css')

it('uses only tokens for colour, radius and shadow in the phone chrome', () => {
  for (const source of [phone, shared]) {
    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(source).not.toMatch(/rgba?\(/)
  }
})

it('gives touch controls 48px through the touch token', () => {
  for (const [source, selector] of [[shared, '.mobile-icon-button'], [phone, '.phone-tool-button']] as const) {
    expect(rule(source, selector), selector).toContain('width: var(--ij-control-height-touch)')
    expect(rule(source, selector), selector).toContain('height: var(--ij-control-height-touch)')
  }
  expect(rule(shared, '.mobile-menu-item')).toContain('min-height: var(--ij-control-height-touch)')
  expect(rule(phone, '.phone-add-key-fab')).toContain('width: 56px')
})

it('floats the sheet at half the screen height with no scrim and the floating shadow', () => {
  const sheet = rule(shared, '.floating-sheet')
  expect(sheet).toContain('height: 50dvh')
  expect(sheet).toContain('border-radius: var(--ij-radius-panel)')
  expect(sheet).toContain('box-shadow: var(--ij-shadow-floating)')
  expect(rule(shared, '.floating-sheet-body')).toContain('overflow: auto')
  expect(shared).not.toMatch(/\.floating-sheet[^{]*::backdrop/)
})

it('draws controls over the canvas white with the floating shadow, and panels at 16px', () => {
  expect(rule(phone, '.phone-floating')).toContain('background: var(--ij-color-surface)')
  expect(rule(phone, '.phone-floating')).toContain('box-shadow: var(--ij-shadow-floating)')
  expect(rule(phone, '.hud-transform-row')).toContain('box-shadow: var(--ij-shadow-floating)')
  expect(rule(shared, '.zoom-control-card')).toContain('box-shadow: var(--ij-shadow-floating)')
  expect(rule(shared, '.mobile-top-bar')).toContain('border-radius: var(--ij-radius-panel)')
  expect(rule(phone, '.editor-phone-main .canvas-region')).toContain('border-radius: var(--ij-radius-panel)')
})

it('marks pressed tools and modes with the accent and open buttons with lavender', () => {
  for (const selector of ['.phone-tool-button[aria-pressed="true"]', '.hud-transform-row button[aria-pressed="true"]']) {
    expect(rule(phone, selector), selector).toContain('background: var(--ij-color-accent)')
    expect(rule(phone, selector), selector).toContain('color: var(--ij-color-on-accent)')
  }
  expect(rule(shared, '.mobile-icon-button[aria-expanded="true"]')).toContain('var(--ij-color-accent-soft)')
  expect(rule(shared, '.zoom-control-button[aria-expanded="true"]')).toContain('var(--ij-color-accent-soft)')
  expect(rule(shared, '.mobile-menu-item[aria-current="page"]')).toContain('var(--ij-color-accent-soft)')
  expect(rule(phone, '.phone-add-key-fab')).toContain('background: var(--ij-color-accent-soft)')
})

it('keeps the 3px focus ring and leaves hover tints to devices that can hover', () => {
  expect(rule(phone, '.phone-tool-button:focus-visible')).toContain('outline: 3px solid var(--ij-color-focus)')
  expect(shared).toContain('outline: 3px solid var(--ij-color-focus)')
  for (const source of [phone, shared]) {
    const outside = source.slice(0, source.indexOf('@media (hover: hover)'))
    expect(outside).not.toMatch(/:hover/)
  }
})

it('draws the X/Y/W/H fields filled, with only a bottom line at border-strong', () => {
  const field = rule(phone, '.key-inspector-sheet .inspector-geometry-box .inspector-field input')
  expect(field).toContain('border: 0')
  expect(field).toContain('border-bottom: 1px solid var(--ij-color-border-strong)')
  expect(field).toContain('background: var(--ij-color-surface)')
  expect(rule(phone, '.key-inspector-sheet .inspector-geometry-box .inspector-field input:focus')).toContain('var(--ij-color-focus)')
})
