import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MarqueeOverlay } from './MarqueeOverlay'

it('uses the Editor accent for marquee hue without changing its opacity or geometry', () => {
  const markup = renderToStaticMarkup(<svg><MarqueeOverlay
    bounds={{ minX: -1, minY: 2, maxX: 3, maxY: 5 }} pixelsPerU={80} /></svg>)
  expect(markup).toContain('fill="var(--ij-color-accent)"')
  expect(markup).toContain('stroke="var(--ij-color-accent)"')
  expect(markup).toContain('fill-opacity="0.08"')
  expect(markup).toContain('x="-1" y="2" width="4" height="3"')
})
