import { afterEach, expect, it } from 'vitest'
import { importKle } from '../../../core/io/kle/import'
import { importToml } from '../../../core/io/toml/import'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { presentIssue } from './issuePresentation'
import { appI18n } from '../../../shared/i18n/i18n'

afterEach(async () => { await appI18n.changeLanguage('en') })

const NINE_KEYS = `version = 1

[[run]]
start = [0, 0]
direction = "column"
keys = ["Q", "A", "Z"]

[[run]]
start = [1, 0]
direction = "column"
keys = [{ legend = { top_left = "!", bottom_left = "1" } }, { legend = "Line\\nbreak" }, {}]

[[run]]
start = [2, 0]
direction = "column"
keys = ["E", "D", "C"]

[[key]]
position = [4, 0]
legend = "Fn"
switch_mount = "mx"

[[group]]
id = "g"
name = "G"
color = "red"
`

function ok<T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> {
  expect(result.ok).toBe(true)
  return result as Extract<T, { ok: true }>
}

it('reports Keys without a Switch Mount once on TOML import, in place of the first per-Key Warning', () => {
  const { layout, issues } = ok(importToml(NINE_KEYS))
  expect(issues.map(issue => issue.code)).toEqual(['switch.missing', 'color.non_canonical'])
  const [summary] = issues
  expect(summary).toEqual({ severity: 'warning', code: 'switch.missing', path: 'keys',
    message: '9 Keys have no Switch Mount (switch_mount): Q, A, Z and 6 more',
    values: { count: 9, more: 6, key1: 'Q', key2: 'A', key3: 'Z' } })
  // The validator itself still reports each Key, for the Inspector.
  expect(validateKeyboardLayout(layout).filter(issue => issue.code === 'switch.missing')).toHaveLength(9)
})

it('names Keys by their legend, falling back to other positions and then the ID', () => {
  const toml = NINE_KEYS.replace('keys = ["Q", "A", "Z"]\n\n[[run]]\nstart = [1, 0]', 'keys = []\n\n[[run]]\nstart = [1, 0]')
  const [summary] = ok(importToml(toml)).issues
  expect(summary.values).toEqual({ count: 6, more: 3, key1: '!', key2: 'Line break', key3: 'key-3' })
})

it('reports the same single Warning on KLE import', () => {
  const { issues } = ok(importKle('[["Q", "W"], ["A"]]'))
  expect(issues.filter(issue => issue.code === 'switch.missing')).toEqual([{ severity: 'warning', code: 'switch.missing',
    path: 'keys', message: '3 Keys have no Switch Mount (switch_mount): Q, W, A', values: { count: 3, more: 0, key1: 'Q', key2: 'W', key3: 'A' } }])
})

it('reports nothing when every Key has a Switch Mount', () => {
  const { issues } = ok(importToml('version = 1\n\n[[run]]\nstart = [0, 0]\nswitch_mount = "mx"\nkeys = ["Q"]\n'))
  expect(issues).toEqual([])
})

it.each([
  ['en', '9 Keys have no Switch Mount (switch_mount): Q, A, Z and 6 more', '1 Key has no Switch Mount (switch_mount): Q'],
  ['ja', 'Switch Mount（switch_mount）が指定されていないキーが9個あります（Q、A、Zほか6個）。', 'Switch Mount（switch_mount）が指定されていないキーが1個あります（Q）。'],
] as const)('shows the count and the first Keys in %s', async (locale, many, one) => {
  await appI18n.changeLanguage(locale)
  const [summary] = ok(importToml(NINE_KEYS)).issues
  expect(presentIssue(summary, appI18n.t).summary).toBe(many)
  const [single] = ok(importToml('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["Q"]\n')).issues
  expect(presentIssue(single, appI18n.t).summary).toBe(one)
})
