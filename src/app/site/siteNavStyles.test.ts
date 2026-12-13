import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const css = readFileSync(new URL('./siteNav.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

it('shows the GitHub mark instead of "GitHub ↗" only below 1100px', () => {
  expect(css).toMatch(/\.site-nav-github-mark \{ display: none; \}/)
  const narrow = css.slice(css.indexOf('@media (max-width: 1099px)'))
  expect(narrow).toMatch(/\.site-nav-external :is\(\[data-collapsible-label\], \.site-nav-external-arrow\) \{ display: none; \}/)
  expect(narrow).toMatch(/\.site-nav-github-mark \{ display: block; \}/)
})
