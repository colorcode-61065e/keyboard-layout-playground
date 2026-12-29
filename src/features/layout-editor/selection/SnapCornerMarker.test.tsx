import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { SnapCornerMarker } from './SnapCornerMarker'

it.each([32, 64, 128])('marks the corner with an 8px dot and a 2px white border around it at %s pixels per u', pixelsPerU => {
  const html = renderToStaticMarkup(<svg><SnapCornerMarker corner={{ x: 1.5, y: -2 }} pixelsPerU={pixelsPerU} /></svg>)
  expect(html).toContain('data-overlay-snap-corner="" pointer-events="none" cx="1.5" cy="-2"')
  // The stroke is centred on r: 4px of dot inside it, 6px in all.
  expect(html).toContain(`r="${5 / pixelsPerU}" fill="var(--ij-color-selection)" stroke="var(--ij-color-surface)" stroke-width="${2 / pixelsPerU}"`)
})
it('draws nothing without a corner', () => {
  expect(renderToStaticMarkup(<svg><SnapCornerMarker pixelsPerU={64} /></svg>)).toBe('<svg></svg>')
})
