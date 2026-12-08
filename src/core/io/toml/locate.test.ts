import { describe, expect, it } from 'vitest'
import { importToml } from './import'
import { locateTomlPath, parseIssuePath } from './locate'

const text = `version = 1

[defaults]
size = [1, 1]

[[run]]
start = [0, 0]
keys = ["Q", "W"]

[[run]]
start = [0, 1]
keys = ["A", { legend = "S", size = [1.5, 1] }]

[[key]]
position = [3, 3]
legend.top_left = "!"
`

describe('parseIssuePath', () => {
  it('splits names and indices', () => {
    expect(parseIssuePath('run[1].keys[0].size')).toEqual(['run', 1, 'keys', 0, 'size'])
    expect(parseIssuePath('version')).toEqual(['version'])
    expect(parseIssuePath('')).toEqual([])
  })
})

describe('locateTomlPath', () => {
  it('finds top-level attributes, table headers and array-of-table entries', () => {
    expect(locateTomlPath(text, 'version')?.line).toBe(1)
    expect(locateTomlPath(text, 'defaults')?.line).toBe(3)
    expect(locateTomlPath(text, 'defaults.size')?.line).toBe(4)
    expect(locateTomlPath(text, 'run[0]')?.line).toBe(6)
    expect(locateTomlPath(text, 'run[1]')?.line).toBe(10)
    expect(locateTomlPath(text, 'key[0].position')?.line).toBe(15)
  })

  it('finds array elements and attributes inside inline tables', () => {
    const element = locateTomlPath(text, 'run[1].keys[1]')
    expect(element).toMatchObject({ line: 12, column: text.split('\n')[11].indexOf('{') })
    const size = locateTomlPath(text, 'run[1].keys[1].size')
    expect(size).toMatchObject({ line: 12, column: text.split('\n')[11].indexOf('size') })
  })

  it('finds dotted keys', () => {
    expect(locateTomlPath(text, 'key[0].legend.top_left')?.line).toBe(16)
    expect(locateTomlPath(text, 'key[0].legend')?.line).toBe(16)
  })

  it('falls back to the closest written ancestor', () => {
    expect(locateTomlPath(text, 'run[0].direction')?.line).toBe(6)
    expect(locateTomlPath(text, 'run[0].keys[0].legend')?.line).toBe(8)
  })

  it('gives nothing for text that does not parse or paths that are not written', () => {
    expect(locateTomlPath('version = ', 'version')).toBeUndefined()
    expect(locateTomlPath(text, 'group[0]')).toBeUndefined()
  })

  it('locates the paths the importer reports', () => {
    const source = `version = 1

[[run]]
start = [0, 0]
keys = ["A", { legend = "B", size = "wide" }]
`
    const result = importToml(source)
    expect(result.ok).toBe(false)
    const located = result.issues.map(issue => locateTomlPath(source, issue.path)?.line)
    expect(located).toContain(5)
  })
})
