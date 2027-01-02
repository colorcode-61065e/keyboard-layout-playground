import { describe, expect, it } from 'vitest'
import { evaluateToml } from './evaluate'

describe('evaluateToml', () => {
  it('returns the layout of valid text', () => {
    const result = evaluateToml('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A", "B"]\n')
    expect(result.layout?.keys).toHaveLength(2)
    expect(result.issues.every(issue => issue.severity !== 'error' && issue.severity !== 'parse-error')).toBe(true)
  })

  it('places syntax errors at the parser position and marks the rest of the line', () => {
    const text = 'version = 1\nfoo = = 2\n'
    const result = evaluateToml(text)
    expect(result.layout).toBeUndefined()
    expect(result.issues[0]).toMatchObject({ severity: 'parse-error', range: { line: 2, column: 6, endLine: 2, endColumn: 9 } })
  })

  it('places schema errors at the attribute', () => {
    const result = evaluateToml('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A", { legend = "B", size = "wide" }]\n')
    expect(result.issues.find(issue => issue.code.startsWith('toml.'))?.range?.line).toBe(5)
  })

  it('places a required attribute that is missing at its table', () => {
    const result = evaluateToml('version = 1\n\n[[run]]\nkeys = ["A"]\n')
    expect(result.issues.find(issue => issue.code === 'toml.required')?.range?.line).toBe(3)
  })

  it('places model checks at the key they came from, across runs and [[key]] tables', () => {
    const text = `version = 1

[[run]]
start = [0, 0]
keys = ["A", "B"]

[[run]]
start = [0, 1]
keys = ["C"]

[[key]]
position = [0, 2]
size = [0, 1]
`
    const issue = evaluateToml(text).issues.find(item => item.code === 'geometry.non_positive_size')
    expect(issue?.range?.line).toBe(11)
  })

  it('places model checks at the table of a part, whatever its kind', () => {
    const text = `version = 1

[[board]]
position = [0, 0]
size = [1, 0]

[[encoder]]
position = [0, 0]

[[trackball]]
position = [0, 0]

[[trackball]]
position = [3, 0]
size = [0, 1]
`
    const lines = evaluateToml(text).issues.filter(item => item.code === 'geometry.non_positive_size').map(issue => issue.range?.line)
    expect(lines.sort((a, b) => a! - b!)).toEqual([3, 13])
  })

  it('places a model check inside a run at the array element', () => {
    const text = 'version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A",\n  { legend = "B", size = [0, 1] }]\n'
    const issue = evaluateToml(text).issues.find(item => item.code === 'geometry.non_positive_size')
    expect(issue?.range?.line).toBe(6)
  })

  it('leaves layout-wide issues without a range', () => {
    const result = evaluateToml('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A"]\n')
    const missing = result.issues.find(issue => issue.code === 'switch.missing')
    expect(missing).toBeDefined()
    expect(missing?.range).toBeUndefined()
  })
})
