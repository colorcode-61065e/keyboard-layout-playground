import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeycapStyle } from '../../../core/model/layout'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { DEFAULT_RENDER_TOKENS } from '../../../core/rendering/tokens'
import { LayoutArtwork } from './LayoutArtwork'

function fixture(profile: KeycapStyle['profile'] = 'DCS') {
  const layout = createDefaultLayout({ name: 'outline' })
  layout.keys = [createDefaultKey({ id: 'k', profile, position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
  layout.keys[0].legend.text.center = 'A'
  return layout
}
it.each(['DCS', 'OEM', 'DSA', 'SA', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const)(
  '%s omits the hard Top outline while preserving one base outline', profile => {
  const visual = computeLayoutVisual(fixture(profile))
  const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="outline" />)
  expect(svg).not.toContain('data-top-outline')
  expect(svg.match(/data-base-outline/g)).toHaveLength(1)
  expect(svg).toContain('stroke="#000000" stroke-width="0.015" stroke-opacity="0.28"')
  expect(svg).not.toMatch(/filter|blur/)
  if (profile === 'LCK') expect(svg.match(/data-lck-concavity/g)).toHaveLength(1)
  else expect(svg).not.toContain('data-lck-concavity')
  if (profile === 'DOYS' || profile === 'LAK') {
    expect(svg.match(/data-raised-highlight/g)).toHaveLength(1)
    expect(svg).not.toContain('data-raised-separation')
    expect(svg.match(/data-raised-wall/g)).toHaveLength(1)
  } else expect(svg).not.toMatch(/data-raised-highlight|data-raised-separation|data-raised-wall/)
  if (['DCS', 'OEM', 'DSA', 'SA'].includes(profile)) {
      expect(svg.match(/data-base-highlight/g)).toHaveLength(1)
      expect(svg.match(/data-base-shadow/g)).toHaveLength(1)
    } else {
      expect(svg).not.toMatch(/data-base-highlight|data-base-shadow/)
      expect(svg.match(/data-base-thickness/g)).toHaveLength(1)
    }
  expect(renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="outline" />)).toBe(svg)
  })
it('gets all base-outline attributes from tokens through the Pure visual model', () => {
  const tokens = { ...DEFAULT_RENDER_TOKENS, baseOutline: { width: .02, color: '#214365', opacity: .45 } }
  const visual = computeLayoutVisual(fixture(), { tokens }); const before = structuredClone(visual)
  const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="override" />)
  expect(svg).toContain('data-base-outline=""')
  expect(svg).toContain('stroke="#214365" stroke-width="0.02" stroke-opacity="0.45"')
  expect(svg).not.toContain('data-top-outline')
  expect(visual).toEqual(before)
})
it('JEWEL renders its Pure outer outline from the shared base-outline token behind rim and stone', () => {
  const layout = fixture('JEWEL')
  const render = (tokens = DEFAULT_RENDER_TOKENS) => renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(layout, { tokens })} resourceNamespace="jewel" />)
  const svg = render()
  expect(svg).not.toMatch(/data-top-outline|data-base-highlight|data-base-shadow|data-lck-concavity|data-raised/)
  expect(svg.match(/data-jewel-outer-outline/g)).toHaveLength(1)
  expect(svg.match(/ stroke="/g)).toHaveLength(2)
  expect(svg).toContain('data-jewel-outer-outline=""')
  expect(svg.indexOf('data-jewel-outer-outline')).toBeLessThan(svg.indexOf('stroke="url(#'))
  expect(svg.indexOf('data-jewel-outer-outline')).toBeLessThan(svg.indexOf('<ellipse'))
  const custom = render({ ...DEFAULT_RENDER_TOKENS, baseOutline: { width: .5, color: '#FF0000', opacity: 1 } })
  expect(custom).toContain('data-jewel-outer-outline=""')
  expect(custom).toContain('stroke="#FF0000" stroke-width="0.5" stroke-opacity="1"')
})
it('ISO Enter uses one solid six-corner Top silhouette and no internal or Top-outline stroke', () => {
  const layout = fixture(); layout.keys[0].shape.primary = { width: 1.25, height: 2 }
  layout.keys[0].shape.secondary = { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }
  const visual = computeLayoutVisual(layout); const body = visual.keys[0].body
  if (body.kind !== 'standard' || body.top.kind !== 'silhouette') throw new Error()
  expect(body.top.silhouette.contours).toHaveLength(1); expect(body.top.silhouette.contours[0]).toHaveLength(6)
  const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="iso" />)
  const paths = svg.match(/<path[^>]*>/g)!
  expect(paths).toHaveLength(6)
  expect(paths[4]).toContain('data-top-highlight')
  const top = paths[5].match(/ d="([^"]+)"/)![1]
  expect(top.match(/M /g)).toHaveLength(1); expect(top.match(/Z/g)).toHaveLength(1); expect(top.match(/ Q /g)).toHaveLength(6)
  expect(svg.match(/ stroke="/g)).toHaveLength(1)
  expect(svg).not.toContain('data-top-outline')
})
it('invalid key color falls back to a solid Top while Formal values remain intact', () => {
  const layout = fixture(); layout.keys[0].keycapStyle = { profile: 'DCS', color: 'invalid' }
  const before = structuredClone(layout); const visual = computeLayoutVisual(layout); const body = visual.keys[0].body
  if (body.kind !== 'standard') throw new Error()
  expect(body.topColor).toEqual({ value: '#F5F3ED', usedFallback: true })
  const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="fallback" />)
  expect(svg).toContain('fill="#F5F3ED"')
  expect(svg).not.toMatch(/data-top-outline|Gradient|url\(#|NaN|undefined/)
  expect(layout).toEqual(before)
})
