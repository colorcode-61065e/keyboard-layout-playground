import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { Phrases } from './Phrases'
import { wholeText } from './wholeText'

it('lets a text wrap only between its phrases, and keeps it one text', () => {
  expect(renderToStaticMarkup(<Phrases text="現在のレイアウトを|置き換えて読み込む" />)).toBe('現在のレイアウトを<wbr/>置き換えて読み込む')
  expect(wholeText('現在のレイアウトを|置き換えて読み込む')).toBe('現在のレイアウトを置き換えて読み込む')
  expect(renderToStaticMarkup(<Phrases text="Replace and import" />)).toBe('Replace and import')
})
