import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { importToml } from '../../../core/io/toml/import'
import { createAppI18n } from '../../../shared/i18n/i18n'
import { presentIssue } from './issuePresentation'

const ja = createAppI18n('ja').t
const en = createAppI18n('en').t
const syntaxIssue = (text: string) => {
  const result = importToml(text)
  expect(result.ok).toBe(false)
  const issue = result.issues.find(item => item.code === 'toml.syntax')!
  expect(issue).toBeDefined()
  return issue
}

describe('TOML syntax errors', () => {
  it.each([
    ['version = 1 x = 2', '「ここで改行が必要です。1行に書ける設定は1つだけです。」', 'Must be a newline'],
    ['version = 1\nname = "open', '文字列の終わりの " がありません。', 'Unterminated string constant'],
    ['version = 1\nkeys = [1, 2', '配列の終わりの ] がありません。', 'Unterminated array'],
    ['version = 1\nversion = 1', '同じ名前が2回書かれています。', 'Defining a key multiple times is invalid'],
    ['version = 01', '数値の先頭に0は書けません（07 は 7）。', 'Leading zeros are not allowed'],
  ])('shows %j as a Japanese summary with the English original', (text, summary, original) => {
    const presented = presentIssue(syntaxIssue(text), ja)
    expect(presented.summary).toBe(summary.replace(/^「|」$/g, ''))
    expect(presented.detail).toBe(original)
    expect(presented.translated).toBe(true)
    expect(presentIssue(syntaxIssue(text), en).detail).toBe(original)
  })

  it('fills in the code point of an unusable character', () => {
    const presented = presentIssue({ code: 'toml.syntax', message: 'Invalid code point U+0007 within comments' }, ja)
    expect(presented.summary).toBe('使えない文字（U+0007）があります。')
  })

  it('shows a sentence the table does not know, such as one from a newer parser, as the English original', () => {
    const presented = presentIssue({ code: 'toml.syntax', message: 'Something new went wrong', details: 'Something new went wrong' }, ja)
    expect(presented).toEqual({ summary: 'Something new went wrong', translated: false })
  })

  it('knows every sentence of the parser in this version', () => {
    // The parser's own table of messages, read from the installed package.
    const source = readFileSync('node_modules/toml-eslint-parser/lib/index.mjs', 'utf8')
    const table = source.slice(source.indexOf('MESSAGES = {'), source.indexOf('};', source.indexOf('MESSAGES = {')))
    const sentences = [...table.matchAll(/:\s*"([^"]+)"/g)].map(match => match[1].replace('{{cp}}', 'U+0000'))
    expect(sentences.length).toBeGreaterThan(20)
    for (const sentence of sentences) {
      expect(presentIssue({ code: 'toml.syntax', message: sentence }, ja).translated, sentence).toBe(true)
    }
  })
})
