// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { clearTomlHandoff, readTomlHandoff, tomlHandoffUrl } from './tomlHandoff'

it('round-trips TOML through the URL fragment', () => {
  const toml = 'version = 1\n# comment & "quotes"\nkeys = ["#", "%", "日本語"]\n'
  const url = new URL(tomlHandoffUrl('/layout-playground', toml), 'https://studio.example')
  expect(url.pathname).toBe('/layout-playground')
  expect(url.search).toBe('')
  expect(readTomlHandoff(url.hash)).toBe(toml)
})

it('ignores fragments that are not a TOML handoff or cannot be decoded', () => {
  expect(readTomlHandoff('')).toBeUndefined()
  expect(readTomlHandoff('#rows')).toBeUndefined()
  expect(readTomlHandoff('#toml=%E0%A4%A')).toBeUndefined()
})

it('clears only a TOML handoff from the address, keeping the path and query', () => {
  window.history.replaceState(null, '', '/layout-playground?x=1' + tomlHandoffUrl('', 'version = 1\n'))
  clearTomlHandoff(window.location, window.history)
  expect(window.location.pathname + window.location.search + window.location.hash).toBe('/layout-playground?x=1')
  window.history.replaceState(null, '', '/toml-guide#rows')
  clearTomlHandoff(window.location, window.history)
  expect(window.location.hash).toBe('#rows')
})
