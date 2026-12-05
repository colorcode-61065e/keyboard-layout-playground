import { describe, expect, it } from 'vitest'
import { highlightCode, type TokenKind } from './highlight'
import { TOML_GUIDE_EXAMPLES } from './tomlGuideExamples'

const kinds = (text: string, language: 'toml' | 'json') => highlightCode(text, language)
  .filter(token => token.kind !== 'plain').map(token => [token.kind, token.text] as [TokenKind, string])

describe('guide code highlighting', () => {
  it('keeps every character of every example, in order', () => {
    for (const example of Object.values(TOML_GUIDE_EXAMPLES)) {
      expect(highlightCode(example.toml, 'toml').map(token => token.text).join('')).toBe(example.toml)
      expect(highlightCode(example.kle, 'json').map(token => token.text).join('')).toBe(example.kle)
    }
  })

  it('colours TOML headers, keys, strings, numbers and comments', () => {
    expect(kinds('[[run]]\nstart = [0, -0.25] # top\nlegend = "a#b"\nflag = true\n', 'toml')).toEqual([
      ['table', '[[run]]'],
      ['key', 'start'], ['punctuation', '='], ['punctuation', '['], ['number', '0'], ['punctuation', ','],
      ['number', '-0.25'], ['punctuation', ']'], ['comment', '# top'],
      ['key', 'legend'], ['punctuation', '='], ['string', '"a#b"'],
      ['key', 'flag'], ['punctuation', '='], ['literal', 'true'],
    ])
  })

  it('does not take an inline array for a table header', () => {
    expect(kinds('keys = [\n  "Q"\n]\n', 'toml').map(([kind]) => kind)).not.toContain('table')
    expect(kinds('[defaults.key]\n', 'toml')).toEqual([['table', '[defaults.key]']])
  })

  it('tells JSON property names from string values', () => {
    expect(kinds('{"a": 7, "x": -0.5}, "Q"', 'json')).toEqual([
      ['punctuation', '{'], ['key', '"a"'], ['punctuation', ':'], ['number', '7'], ['punctuation', ','],
      ['key', '"x"'], ['punctuation', ':'], ['number', '-0.5'], ['punctuation', '}'], ['punctuation', ','],
      ['string', '"Q"'],
    ])
  })
})
