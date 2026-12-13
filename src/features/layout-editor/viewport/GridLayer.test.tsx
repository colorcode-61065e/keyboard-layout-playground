import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { VIEWPORT_TOKENS } from '../../../core/viewport/tokens'
import { GridLayer } from './GridLayer'

const multiplierAt = (percent: number) => renderToStaticMarkup(<svg><GridLayer spacing={{ x: .25, y: .25 }}
  pixelsPerU={VIEWPORT_TOKENS.defaultPixelsPerU * percent / 100} viewBox={{ x: 0, y: 0, width: 10, height: 10 }}
  background="#E8E8E8" patternId="grid" /></svg>).match(/data-grid-multiplier="(\d+)"/)?.[1]

it('draws a 0.25u grid at every 0.25u at the phone overview (57%) and every 0.5u at 45%', () => {
  expect(multiplierAt(57)).toBe('1')
  expect(multiplierAt(45)).toBe('2')
  expect(multiplierAt(100)).toBe('1')
})
