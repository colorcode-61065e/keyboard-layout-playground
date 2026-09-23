import type { ImportSample } from './importSession'
import tomlSample from './fixtures/layout.toml?raw'
import tomlFixtureUrl from './fixtures/layout.toml?url'
import kleSample from './fixtures/layout.json?raw'
import kleFixtureUrl from './fixtures/layout.json?url'

export const IO_FIXTURE_URLS = Object.freeze({ toml: tomlFixtureUrl, kle: kleFixtureUrl })

export const IO_SAMPLES: readonly ImportSample[] = [
  { name: 'TOML · Run / Entities / mm / omitted IDs', format: 'toml', text: tomlSample },
  { name: 'KLE · rotation / ISO / fractional / inert HTML / unknown', format: 'kle', text: kleSample },
  { name: 'TOML · Warning raw values / missing & duplicate references', format: 'toml', text: `version = 1
[[key]]
id = "key-11"
position = [0.125, -0.05]
size = [0.84, 1.0]
profile = "DSA"
profile_row = 9
color = "not a color"
switch_mount = "mx"
group = "missing-group"
tags = ["missing-tag", "missing-tag"]
[[key]]
position = [2.125, 0.05]
legend = "Mount unspecified / size unset"
` },
  { name: 'TOML · Parse Error', format: 'toml', text: 'version = [' },
  { name: 'TOML · strict unknown Schema Error', format: 'toml', text: 'version = 1\ngrid_size = 0.25' },
  { name: 'TOML · Semantic Error', format: 'toml', text: 'version = 1\n[[key]]\nposition = [0,0]\nsize = [0.0,1.0]' },
  { name: 'KLE · Parse Error (JSON5 not accepted)', format: 'kle', text: "[['A']]" },
  { name: 'KLE · Schema Error', format: 'kle', text: '[[{"w":"wide"}, "A"]]' },
  { name: 'TOML · valid empty', format: 'toml', text: 'version = 1' },
  { name: 'KLE · valid empty', format: 'kle', text: '[]' },
  { name: 'TOML · zero keys / Metadata / Entities', format: 'toml', text: `version = 1
[metadata]
name = "Entities without keys"
description = "<script>literal, not executable</script>"
[[group]]
name = "Empty group"
[[tag]]
name = "Tag"
` },
  { name: 'TOML · literal newline (not KLE Export boundary validation)', format: 'toml', text: 'version = 1\n[[key]]\nposition = [0,0]\nlegend = """A\nB"""' },
]
