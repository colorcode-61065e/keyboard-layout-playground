import { expect, it } from 'vitest'
import { importToml } from './import'
import { parseTomlValues } from './parser'

it.each([
  ['1', 1n], ['-12', -12n], ['+12', 12n], ['1_234', 1234n],
  ['0xDEAD_BEEF', 3735928559n], ['0o755', 493n], ['0b1010', 10n],
] as const)('preserves exact TOML integer syntax %s as bigint', (literal, expected) => {
  expect(parseTomlValues(`value = ${literal}`).value).toBe(expected)
})
it('distinguishes integer and integral float nodes and keeps ordinary float precision', () => {
  expect(parseTomlValues('integer = 1\nfloat = 1.0\nprecise = -0.000000123')).toEqual({ integer: 1n, float: 1, precise: -0.000000123 })
  const result = importToml('version = 1\n[[key]]\nposition = [-12,1.123456789]\nsize = [0x2,1]\nprofile_row = 0b10')
  expect(result).toMatchObject({ ok: true, layout: { keys: [{ position: { x: -12, y: 1.123456789 }, shape: { primary: { width: 2, height: 1 } }, keycapStyle: { profileRow: 2 } }] } })
})
it.each([
  'position = [9007199254740993,0]', 'size = [9007199254740993,1]', 'rotation = 9007199254740993',
])('rejects unsafe integer Geometry instead of rounding it: %s', field => {
  const result = importToml(`version = 1\n[[key]]\n${field.startsWith('position') ? '' : 'position = [0,0]\n'}${field}`)
  expect(result).toMatchObject({ ok: false, issues: [expect.objectContaining({ severity: 'error', code: 'toml.integer_range' })] })
  expect(result).not.toHaveProperty('layout')
})
it.each([
  'version = 1\nversion = 1',
  'version = 1\n[metadata]\n[metadata]',
  'version = 1\nmetadata = "x"\n[metadata]',
  'version = 1\nmetadata.name = "A"\nmetadata.name.first = "B"',
  'version = 1\nmetadata = { name = "A", name = "B" }',
  'version = 1\n[[key]',
  'version = 1\n[[key]x',
])('rejects duplicate/conflicting/malformed TOML declarations: %s', text => {
  expect(importToml(text)).toMatchObject({ ok: false, issues: [expect.objectContaining({ severity: 'parse-error', code: 'toml.syntax', path: '', message: expect.any(String), line: expect.any(Number), column: expect.any(Number) })] })
})
it('converts quoted/dotted keys, arrays, inline tables, tables and nested arrays of tables using AST paths', () => {
  const raw = parseTomlValues(`root."quoted.key" = [{ x = 1 }, true, "text", 1.5]
[[parent]]
id = "first"
[parent.child]
value = -2
[[parent.items]]
name = "one"
[[parent.items]]
name = "two"
[[parent]]
id = "second"
[parent.child]
value = 3`)
  expect(raw).toEqual({ root: { 'quoted.key': [{ x: 1n }, true, 'text', 1.5] }, parent: [
    { id: 'first', child: { value: -2n }, items: [{ name: 'one' }, { name: 'two' }] },
    { id: 'second', child: { value: 3n } },
  ] })
})
it('allows an implicit parent to be explicitly defined later without replacing its child', () => {
  expect(parseTomlValues('[a.b]\nx = 1\n[a]\ny = 2')).toEqual({ a: { b: { x: 1n }, y: 2n } })
})
it('treats special object property names as data, not prototype operations', () => {
  const raw = parseTomlValues('__proto__.polluted = true\nconstructor.name = "data"')
  expect(Object.hasOwn(raw, '__proto__')).toBe(true)
  expect(raw.__proto__).toEqual({ polluted: true })
  expect(raw.constructor).toEqual({ name: 'data' })
  expect(Object.prototype).not.toHaveProperty('polluted')
  expect(importToml('version = 1\n__proto__.polluted = true')).toMatchObject({ ok: false })
})
it('returns independent plain values without AST parent links or source locations', () => {
  const text = 'version = 1\n[[key]]\nposition = [0,0]\nlegend = "A"'
  const first = parseTomlValues(text)
  const second = parseTomlValues(text)
  expect(second).toEqual(first)
  expect(first).not.toHaveProperty('body')
  expect(first).not.toHaveProperty('loc')
  const rawKeys = first.key as Record<string, unknown>[]
  rawKeys[0].legend = 'changed'
  expect(parseTomlValues(text)).toEqual(second)
})
