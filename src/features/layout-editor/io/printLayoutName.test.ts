import { describe, expect, it, vi } from 'vitest'
import { fitLayoutName } from './printLayoutName'

/** Every UTF-16 unit is 1 wide. */
const measure = (text: string) => text.length

describe('layout name in the footer', () => {
  it('keeps a name that fits', () => {
    expect(fitLayoutName('自作キーボード', 7, measure)).toBe('自作キーボード')
    expect(fitLayoutName('A', 0.5, measure)).toBe('…')
  })
  it('puts line breaks on one line', () => {
    expect(fitLayoutName(' 一行目\r\n\n二行目\n', 99, measure)).toBe('一行目 二行目')
  })
  it('uses the room there is for a long name, ellipsis included', () => {
    expect(fitLayoutName('abcdefghij', 6, measure)).toBe('abcde…')
    expect(fitLayoutName('abcd  efghij', 6, measure)).toBe('abcd…')
  })
  it.each([['👨‍👩‍👧', 'emoji joined from several'], ['か\u3099', 'combining mark'], ['🇯🇵', 'flag'], ['𠮷', 'surrogate pair']])('never cuts inside %s (%s)', cluster => {
    const name = cluster.repeat(5)
    for (let width = 1; width < name.length; width += 1) {
      const text = fitLayoutName(name, width, measure)
      expect(text.endsWith('…')).toBe(true)
      expect((text.length - 1) % cluster.length).toBe(0)
      expect(text.length).toBeLessThanOrEqual(width)
    }
  })
  it('still keeps surrogate pairs whole without Intl.Segmenter', () => {
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined })
    expect(fitLayoutName('𠮷𠮷𠮷', 4, measure)).toBe('𠮷…')
    vi.unstubAllGlobals()
  })
})
