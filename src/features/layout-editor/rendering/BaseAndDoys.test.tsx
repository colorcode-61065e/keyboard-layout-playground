import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { darkenBaseColor } from '../../../core/rendering/color'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { DEFAULT_RENDER_TOKENS } from '../../../core/rendering/tokens'
import { LayoutArtwork } from './LayoutArtwork'

function fixture(profile: 'DCS' | 'DOYS' | 'LAK' | 'LCK' | 'JEWEL' = 'DCS', width = 1) {
  const layout = createDefaultLayout({ name: 'test' })
  layout.keys = [createDefaultKey({ id: 'k', profile, position: { x: 0, y: 0 }, primary: { width, height: 1 } })]
  layout.keys[0].legend.text.center = 'A'
  return layout
}
it('renders darker base, base outline, solid specified Top and Legend in order', () => {
  const l = fixture(); l.keys[0].keycapStyle = { profile: 'DCS', color: 'invalid' }
  const before = structuredClone(l)
  const tokens = { ...DEFAULT_RENDER_TOKENS, baseOutline: { width: .025, color: '#234567', opacity: .5 } }
  const visual = computeLayoutVisual(l, { tokens }); const vBefore = structuredClone(visual)
  const render = () => renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="base" />)
  const svg = render(); const paths = svg.match(/<path[^>]*>/g)!
  expect(paths).toHaveLength(6)
  expect(paths[0]).toContain('data-base-highlight')
  expect(paths[1]).toContain('data-base-shadow')
  expect(paths[2]).toContain('fill="' + darkenBaseColor('#F5F3ED', DEFAULT_RENDER_TOKENS.surface.baseShadowAmount) + '"')
  expect(paths[3]).toContain('data-base-outline')
  expect(paths[3]).toContain('fill="none" stroke="#234567" stroke-width="0.025" stroke-opacity="0.5" stroke-linejoin="round"')
  expect(paths[4]).toContain('data-top-highlight')
  expect(paths[5]).toContain('fill="#F5F3ED"')
  expect(svg).not.toMatch(/data-top-outline|url\(#|Gradient/)
  expect(svg.indexOf(paths[5])).toBeLessThan(svg.indexOf('<text'))
  expect(render()).toBe(svg); expect(visual).toEqual(vBefore); expect(l).toEqual(before)
})
it('ISO base outline and solid Top each use one closed union perimeter with no internal line', () => {
  const l = fixture(); l.keys[0].shape.primary = { width: 1.25, height: 2 }
  l.keys[0].shape.secondary = { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }
  const svg = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(l)} resourceNamespace="iso" />)
  const paths = svg.match(/<path[^>]*>/g)!
  expect(paths).toHaveLength(6)
  expect(paths[3].match(/ d="([^"]+)"/)![1]).toBe(paths[2].match(/ d="([^"]+)"/)![1])
  for (const path of paths) {
    const d = path.match(/ d="([^"]+)"/)![1]
    expect(d.match(/M /g)).toHaveLength(1); expect(d.match(/ Q /g)).toHaveLength(6); expect(d.match(/ Z/g)).toHaveLength(1)
  }
  expect(svg.match(/ stroke="/g)).toHaveLength(1)
})
it.each([1, 1.25, 2])('DOYS %su renders raised circle/capsule layers and a solid Top face', width => {
  const visual = computeLayoutVisual(fixture('DOYS', width)); const body = visual.keys[0].body
  if (body.kind !== 'standard') throw new Error()
  expect(body.baseColor).toBe(body.topColor.value)
  const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="doys" />)
  expect(svg.match(/data-raised-highlight/g)).toHaveLength(1)
  expect(svg).not.toContain('data-raised-separation')
  expect(svg.match(/data-raised-wall/g)).toHaveLength(1)
  if (width === 1) {
    const circles = svg.match(/<circle[^>]*>/g)!
    expect(circles).toHaveLength(3)
    expect(circles[1]).toContain('data-raised-highlight')
    expect(circles[1]).toContain('transform="translate(-0.0070710678118654745 -0.0070710678118654745)"')
    expect(circles[2]).toContain('cx="0.5" cy="0.485" r="0.35" fill="#F5F3ED"')
  } else {
    const rects = svg.match(/<rect[^>]*>/g)!
    expect(rects).toHaveLength(3)
    expect(rects[1]).toContain('data-raised-highlight')
    expect(Number(rects[2].match(/ width="([^"]+)"/)![1])).toBeCloseTo(width - .30)
    expect(rects[2]).toContain('height="0.7" rx="0.35" ry="0.35"')
    expect(rects[2]).toContain('fill="#F5F3ED"')
  }
  expect(svg).not.toMatch(/ellipse|Gradient|url\(#|data-top-outline/)
  expect(svg.match(/<path /g)).toHaveLength(3)
})
it.each([1, 1.25, 2])('LCK %su renders full-surface spherical concavity on its circle/capsule', width => {
  const visual = computeLayoutVisual(fixture('LCK', width)); const body = visual.keys[0].body
  if (body.kind !== 'standard') throw new Error()
  expect(body.baseColor).toBe(body.topColor.value)
  expect(body.relief?.kind).toBe('concave-spherical')
  const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="lck" />)
  expect(svg.match(/data-lck-concavity/g)).toHaveLength(1)
  expect(svg.match(/<linearGradient/g)).toHaveLength(1)
  expect(svg.match(/<stop /g)).toHaveLength(5)
  expect(svg).toContain('fill="url(#')
  expect(svg).not.toMatch(/radialGradient|ellipse|data-top-outline|filter|blur/)
  if (width === 1) expect(svg.match(/<circle[^>]*>/g)).toHaveLength(1)
  else {
    const rects = svg.match(/<rect[^>]*>/g)!
    expect(rects).toHaveLength(1)
    for (const rect of rects) expect(rect).toContain('rx="0.395" ry="0.395"')
  }
})
it.each([1, 2])('LAK %su renders raised rounded silhouette layers without capsule or gradient', width => {
  const visual = computeLayoutVisual(fixture('LAK', width)); const body = visual.keys[0].body
  if (body.kind !== 'standard') throw new Error()
  expect(body.top.kind).toBe('silhouette')
  expect(body.baseColor).toBe(body.topColor.value)
  const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="lak" />)
  expect(svg.match(/data-raised-highlight/g)).toHaveLength(1)
  expect(svg).not.toContain('data-raised-separation')
  expect(svg.match(/data-raised-wall/g)).toHaveLength(1)
  expect(svg.match(/<path /g)).toHaveLength(6)
  expect(svg).not.toMatch(/<rect|<circle|Gradient|url\(#|data-top-outline|filter|blur/)
  expect(svg.match(/fill="#F5F3ED"/g)).toHaveLength(2)
})
it('JEWEL shares only the common base-outline token with Standard visuals', () => {
  const l = fixture('JEWEL')
  const render = (tokens = DEFAULT_RENDER_TOKENS) => renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(l, { tokens })} resourceNamespace="j" />)
  expect(render()).not.toContain('data-base-outline')
  expect(render()).toContain('data-jewel-outer-outline')
  expect(render()).not.toMatch(/data-base-highlight|data-base-shadow|data-raised-separation/)
  expect(render()).toContain('<radialGradient')
  const custom = render({ ...DEFAULT_RENDER_TOKENS, baseOutline: { width: 1, color: '#FFFFFF', opacity: 1 } })
  expect(custom).toContain('data-jewel-outer-outline=""')
  expect(custom).toContain('stroke="#FFFFFF" stroke-width="1" stroke-opacity="1"')
})
