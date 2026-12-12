import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const css = readFileSync(new URL('./tomlGuide.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rule = (selector: string) => [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)]
  .filter(([, selectors]) => selectors.split(',').some(item => item.trim() === selector)).map(([, , body]) => body).join(';')

it('leaves sections off screen undrawn, with an estimated height, and keeps the space between sections', () => {
  expect(rule('.toml-guide-section')).toMatch(/content-visibility:\s*auto/)
  expect(rule('.toml-guide-section')).toMatch(/contain-intrinsic-size:\s*auto \d+px/)
  expect(rule('.toml-guide-phone .toml-guide-section')).toMatch(/contain-intrinsic-size:\s*auto \d+px/)
  // The containment keeps the last element's margin inside the section; it is dropped so it does not add to the gap.
  expect(rule('.toml-guide-section > :last-child')).toMatch(/margin-bottom:\s*0/)
  expect(rule('.toml-guide-section > .toml-guide-subsection:last-child > :last-child')).toMatch(/margin-bottom:\s*0/)
})
