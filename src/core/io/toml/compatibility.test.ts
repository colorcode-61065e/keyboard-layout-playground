import { expect, it } from 'vitest'
import { parseTomlValues } from './parser'
import { importToml } from './import'
import { validateTomlSchema } from './schema'

function layout(text: string) {
  const result = importToml(`version = 1\n${text}`)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result.layout
}
it('preserves Run order and each Run keys order', () => {
  const model = layout('[[run]]\nstart = [0,0]\nkeys = ["A1","A2"]\n[[run]]\nstart = [0,1]\nkeys = ["B1","B2"]')
  expect(model.keys.map(k => k.legend.text.center)).toEqual(['A1', 'A2', 'B1', 'B2'])
})
it('preserves independent Key array order', () => {
  const model = layout(['A', 'B', 'C'].map(id => `[[key]]\nid = "${id}"\nposition = [0,0]`).join('\n'))
  expect(model.keys.map(k => k.id)).toEqual(['A', 'B', 'C'])
})
const interleaved = `[[key]]
id = "A"
position = [0,0]
[[run]]
start = [1,0]
keys = [{ id = "B", legend = "B" }, { id = "C", legend = "C" }]
[[key]]
id = "D"
position = [4,0]
[[run]]
start = [5,0]
keys = [{ id = "E", legend = "E" }, { id = "F", legend = "F" }]`
it('canonically normalizes interleaved source to B,C,E,F,A,D', () => {
  const model = layout(interleaved)
  expect(model.keys.map(k => k.id)).toEqual(['B', 'C', 'E', 'F', 'A', 'D'])
  expect(model.tomlRunHints).toEqual([
    { keyIds: ['B', 'C'], direction: 'row', sourceOrder: 0 },
    { keyIds: ['E', 'F'], direction: 'row', sourceOrder: 1 },
  ])
  expect(layout(interleaved)).toEqual(model)
})
it('reserves explicit IDs globally and fills missing IDs in canonical Key order', () => {
  const text = interleaved.replace('id = "A"', 'id = "key-1"').replace('id = "B", ', '').replace('id = "F", ', '').replace('id = "D"', 'legend = "D"')
  const model = layout(text)
  expect(model.keys.map(k => k.id)).toEqual(['key-2', 'C', 'E', 'key-3', 'key-1', 'key-4'])
  expect(model.keys.map(k => k.legend.text.center)).toEqual(['B', 'C', 'E', 'F', undefined, 'D'])
})
it('distinguishes TOML integer version from floating-point version', () => {
  expect(importToml('version = 1')).toMatchObject({ ok: true })
  expect(importToml('version = 1.0')).toMatchObject({ ok: false, issues: [expect.objectContaining({ code: 'toml.type', path: 'version' })] })
})
it('keeps integer types until schema validation, then converts safe numbers only at the format boundary', () => {
  const raw = parseTomlValues('version = 1\n[[key]]\nposition = [2,1.123456789]\nprofile_row = 9007199254740991\nlegend_size = 9')
  expect(typeof raw.version).toBe('bigint')
  const checked = validateTomlSchema(raw)
  expect(checked.issues).toEqual([])
  expect(typeof checked.document!.version).toBe('number')
  expect(checked.document!.key![0].profile_row).toBe(Number.MAX_SAFE_INTEGER)
  expect(checked.document!.key![0].position).toEqual([2, 1.123456789])
  expect(typeof raw.version).toBe('bigint')
})
it('rejects unsafe integer profile_row without leaking BigInt to the model', () => {
  const result = importToml('version = 1\n[[key]]\nposition = [0,0]\nprofile_row = 9007199254740993')
  expect(result).toMatchObject({ ok: false, issues: [expect.objectContaining({ code: 'toml.integer_range' })] })
  expect(result).not.toHaveProperty('layout')
})
// Official TOML 1.1 String and Inline Table sections, compared with TOML 1.0:
// https://toml.io/en/v1.1.0#string and https://toml.io/en/v1.1.0#inline-table
it.each([
  ['hexadecimal escape', 'metadata = { name = "\\x41" }'],
  ['escape character', 'metadata = { name = "\\e" }'],
  ['multiline inline table', 'metadata = {\nname = "A"\n}'],
  ['inline table trailing comma', 'metadata = { name = "A", }'],
])('rejects TOML 1.1-only %s at the parser boundary', (_, text) => {
  const result = importToml(`version = 1\n${text}`)
  expect(result).toMatchObject({ ok: false, issues: [expect.objectContaining({ severity: 'parse-error', code: 'toml.syntax', path: '', message: expect.any(String) })] })
  expect(result).not.toHaveProperty('layout')
})
it('accepts TOML 1.0 equivalents without rejecting literal backslashes or multiline string content', () => {
  const model = layout('metadata = { name = "\\u0041", description = """line1\nline2""" }\n[[key]]\nposition = [1.123456789,-0.000000123]\nlegend = \'\\x41\'')
  expect(model.metadata).toEqual({ name: 'A', description: 'line1\nline2' })
  expect(model.keys[0].legend.text.center).toBe('\\x41')
  expect(model.keys[0].position).toEqual({ x: 1.123456789, y: -0.000000123 })
})
