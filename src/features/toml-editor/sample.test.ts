import { expect, it } from 'vitest'
import { importToml } from '../../core/io/toml/import'
import { TOML_EDITOR_SAMPLE } from './sample'

it('imports the sample without any issue', () => {
  const result = importToml(TOML_EDITOR_SAMPLE)
  expect(result.issues).toEqual([])
  expect(result.ok).toBe(true)
  if (result.ok) expect(result.layout.keys).toHaveLength(18)
})

it('shows [defaults.key] and a key wider than 1u', () => {
  expect(TOML_EDITOR_SAMPLE).toMatch(/^\[defaults\.key\]\nswitch_mount = "mx"$/m)
  expect(TOML_EDITOR_SAMPLE).toContain('{ legend = "Space", size = [1.5, 1] }')
  const result = importToml(TOML_EDITOR_SAMPLE)
  if (!result.ok) throw new Error('Sample did not import')
  const space = result.layout.keys.find(key => JSON.stringify(key).includes('"Space"'))
  expect(JSON.stringify(space)).toContain('1.5')
})
