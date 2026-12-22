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

it('puts the fine controls toggle in its own white card, lavender when on, and the panel in a 16px card', () => {
  const card = rule(phone, '.hud-fine-toggle-card')
  expect(card).toContain('background: var(--ij-color-surface)')
  expect(card).toContain('box-shadow: var(--ij-shadow-floating)')
  expect(card).toContain('border-radius: var(--ij-radius-panel)')
  // Shared with the PC layout: the selector names both roots.
  expect(phone).toMatch(/:is\(\.editor-viewport-phone, \.editor-viewport-desk\) \.hud-transform-bar \{[^}]*gap: var\(--ij-space-2\)/)
  const on = rule(phone, '.hud-fine-toggle-phone[aria-pressed="true"]')
  expect(on).toContain('background: var(--ij-color-accent-soft)')
  expect(on).not.toContain('border')
  expect(on).not.toMatch(/var\(--ij-color-accent\)/)
  const panel = phone.match(/:is\(\.editor-viewport-phone, \.editor-viewport-desk\) \.hud-fine-panel-phone \{([^}]*)\}/)![1]
  expect(panel).toContain('margin: 0 var(--ij-space-1)')
  expect(panel).toContain('padding: var(--ij-space-3)')
  expect(panel).toContain('border-radius: var(--ij-radius-panel)')
  expect(panel).toContain('box-shadow: var(--ij-shadow-floating)')
  expect(rule(phone, '.hud-fine-panel-phone .phone-fine-apply')).toContain('background: var(--ij-color-accent)')
  expect(rule(phone, '.hud-fine-panel-phone .anchor-picker button[aria-pressed="true"]')).toContain('background: var(--ij-color-accent)')
})

it('draws the fine controls fields like the detail sheet: bottom line only, 2px focus line, unit inside', () => {
  const field = rule(phone, '.hud-fine-panel-phone .numeric-controls-phone input')
  expect(field).toContain('border: 0')
  expect(field).toContain('border-bottom: 1px solid var(--ij-color-border-strong)')
  expect(rule(phone, '.hud-fine-panel-phone .numeric-controls-phone input:focus')).toContain('border-bottom: 2px solid var(--ij-color-focus)')
  expect(rule(phone, '.hud-fine-panel-phone .phone-number-unit')).toContain('position: absolute')
})

it('rounds the name bubble and the tool description at 12px, leaving the 8px tooltip token to the rest', () => {
  const tooltip = css('../../../shared/ui/iconTooltips.css')
  expect(rule(tooltip, '.icon-tooltip')).toContain('border-radius: var(--ij-radius-control)')
  expect(rule(tooltip, '.icon-tooltip')).toContain('padding: var(--ij-space-1) 10px')
  expect(rule(phone, '.phone-tool-hint-bubble')).toContain('border-radius: var(--ij-radius-control)')
  const tokens = readFileSync(new URL('../../../styles/design-tokens.css', import.meta.url), 'utf8')
  expect(tokens).toContain('--ij-radius-tooltip: 8px;')
  expect(tokens).toContain('--ij-radius-control: 12px;')
})

it('keeps the detail sheet right of the toolbar on a tablet, and full width on a phone', () => {
  const sheet = rule(phone, '.floating-sheet.phone-detail-sheet')
  expect(sheet).toContain('left: auto')
  expect(sheet).toContain('--phone-toolbar-reserve: 296px')
  expect(sheet).toContain('width: min(560px, calc(100vw - var(--phone-toolbar-reserve)))')
  // 296px + 360px: narrower, the sheet would be too narrow beside the toolbar.
  expect(phone).toMatch(/@media \(max-width: 655px\) \{\s*\.floating-sheet\.phone-detail-sheet \{ left: var\(--ij-space-2\); width: auto; \}/)
})

it('keeps the selection on the line of the detail heading, with narrower buttons and gaps in a narrow sheet', () => {
  const narrow = phone.match(/@media \(max-width: 455px\), \(min-width: 656px\) and \(max-width: 735px\) \{([\s\S]*?\})\s*\}/)?.[1] ?? ''
  expect(rule(narrow, '.phone-detail-sheet > .floating-sheet-header')).toContain('gap: var(--ij-space-1)')
  const button = rule(narrow, '.phone-detail-sheet > .floating-sheet-header .mobile-icon-button')
  expect(button).toContain('width: 44px')
  expect(button).not.toContain('height')
  expect(phone).not.toContain('grid-row: 2')
  // Only the selection shrinks, to an ellipsis; the heading does not.
  expect(rule(shared, '.floating-sheet-header')).not.toContain('wrap')
  expect(rule(phone, '.phone-detail-sheet .floating-sheet-title')).toContain('flex-shrink: 0')
  const chip = rule(phone, '.phone-sheet-chip')
  for (const declaration of ['flex: 0 1 auto', 'min-width: 0', 'text-overflow: ellipsis', 'white-space: nowrap']) expect(chip).toContain(declaration)
  const desk = css('../viewport/desk.css')
  expect(rule(desk, '.editor-detail-card .editor-card-title')).toContain('flex-shrink: 0')
  expect(rule(desk, '.editor-card-header')).not.toContain('wrap')
})

it('keeps Delete red whichever stylesheet loads last', () => {
  expect(rule(phone, '.mobile-icon-button.phone-delete-button')).toContain('color: var(--ij-color-danger)')
})

it('underlines the links of About this page in the link colour', () => {
  expect(phone).toMatch(/\.editor-about :is\(a, a:visited\) \{[^}]*color: var\(--ij-color-link\);[^}]*text-decoration: underline;/)
})
