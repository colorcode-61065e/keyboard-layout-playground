import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { SnapCornerMarker } from './SnapCornerMarker'

it.each([32, 64, 128])('marks the corner with 8 CSS pixels at %s pixels per u', pixelsPerU => {
  const html = renderToStaticMarkup(<svg><SnapCornerMarker corner={{ x: 1.5, y: -2 }} pixelsPerU={pixelsPerU} /></svg>)
  expect(html).toContain('data-overlay-snap-corner="" pointer-events="none" cx="1.5" cy="-2"')
  expect(html).toContain(`r="${4 / pixelsPerU}"`)
})
it('draws nothing without a corner', () => {
  expect(renderToStaticMarkup(<svg><SnapCornerMarker pixelsPerU={64} /></svg>)).toBe('<svg></svg>')
})
