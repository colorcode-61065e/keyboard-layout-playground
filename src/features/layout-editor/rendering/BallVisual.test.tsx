import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultLayout, createDefaultTrackball } from '../../../core/model/defaults'
import type { Trackball } from '../../../core/model/layout'
import { mixColor } from '../../../core/rendering/color'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { ballGrainAt, computePartVisuals } from '../../../core/rendering/partVisual'
import type { BallLook } from '../../../core/rendering/types'
import { mmToU } from '../../../core/units/measurement'

import { PlacementPreview } from '../placement/PlacementPreview'
import { LayoutArtwork } from './LayoutArtwork'

const ball = (color: string, mm = 34, more: Partial<Trackball> = {}): Trackball => {
  const part = createDefaultTrackball({ id: 'ball', position: { x: 0, y: 0 } })
  return { ...part, color, circle: { ...part.circle, diameter: mmToU(mm) }, ...more }
}
function look(part: Trackball): BallLook {
  const visual = computePartVisuals(part, 'drawn', '#FFFFFF').find(item => item.shape === 'round')
  if (visual?.shape !== 'round' || visual.look.kind !== 'ball') throw new Error('not a ball')
  return visual.look
}
const artwork = (parts: Trackball[], namespace = 'one', grain = 1) =>
  renderToStaticMarkup(<svg><LayoutArtwork visual={computeLayoutVisual({ ...createDefaultLayout({ name: '' }), parts })} resourceNamespace={namespace} ballGrain={grain} /></svg>)

describe('the look of a ball', () => {
  it.each(['#E9E9EC', '#B3202A', '#1B1B22', '#5B3FA8', '#D98A12', '#8FB83A'])('is made of its color %s', color => {
    const { body, grain, edgeColor } = look(ball(color))
    expect(body.stops.map(stop => stop.color)).toEqual([mixColor(color, '#FFFFFF', .32), color, mixColor(color, '#000000', .5), mixColor(color, '#000000', .72)])
    expect(grain.light).toBe(mixColor(color, '#FFFFFF', .78))
    expect(edgeColor).toBe(mixColor(color, '#000000', .45))
    // Light flakes do not show on a light ball.
    expect(grain.dark.strength > 0).toBe(color === '#E9E9EC')
  })
  it('has a highlight that is narrower toward the light at the upper left, whichever way the part is turned', () => {
    const { highlight, core, rim } = look(ball('#B3202A'))
    expect(highlight.squash).toBe(.58)
    expect(core.toLight).toBeLessThan(core.across)
    expect(highlight.center.x).toBe(highlight.center.y)
    expect(highlight.center.x).toBeLessThan(0)
    expect(rim.from.x).toBeLessThan(rim.to.x)
    for (const rotation of [30, 90, 200]) expect(look(ball('#B3202A', 34, { rotation }))).toEqual(look(ball('#B3202A')))
  })
  it('breaks up the highlight less on a small ball', () => {
    const amount = (mm: number) => look(ball('#B3202A', mm)).highlight.amount
    expect([amount(34), amount(19), amount(10)]).toEqual([1, 1, .5])
    expect(amount(14)).toBeGreaterThan(amount(12))
  })
  it('stays inside the circle', () => {
    for (const mm of [1, 10, 34, 60]) {
      const { rim, edgeWidth } = look(ball('#B3202A', mm)), radius = mmToU(mm) / 2
      expect(rim.radius + rim.width / 2 + edgeWidth).toBeCloseTo(radius, 12)
      expect(rim.radius).toBeGreaterThan(0)
    }
  })
})

describe('the drawing of a ball', () => {
  it('is the same each time, and has the same grain wherever the ball lies', () => {
    expect(artwork([ball('#B3202A')])).toBe(artwork([ball('#B3202A')]))
    const own = (markup: string) => markup.slice(markup.indexOf('<defs><radialGradient'))
    expect(own(artwork([ball('#B3202A', 34, { position: { x: 5, y: -7 } })]))).toBe(own(artwork([ball('#B3202A')])))
  })
  it('has no filter without the grain, both where one goes over into the other, and the grain alone in full', () => {
    const smooth = artwork([ball('#B3202A')], 'one', 0), mixed = artwork([ball('#B3202A')], 'one', .25), grained = artwork([ball('#B3202A')])
    // A picture that does not ask for the grain has none.
    expect(renderToStaticMarkup(<svg><LayoutArtwork visual={computeLayoutVisual({ ...createDefaultLayout({ name: '' }), parts: [ball('#B3202A')] })} resourceNamespace="one" /></svg>)).toBe(smooth)
    expect(smooth).not.toMatch(/filter|data-part-grain/)
    expect(smooth.match(/data-part-smooth|data-part-highlight/g)).toHaveLength(2)
    expect(mixed).toMatch(/data-part-smooth.*<g opacity="0.25"><circle[^>]*ball-body[^>]*><\/circle><g data-part-grain/)
    expect(grained).not.toMatch(/data-part-smooth|ball-veil|ball-gloss/)
    for (const markup of [smooth, mixed]) expect([...new Set([...markup.matchAll(/url\(#([^)]+)\)/g)].map(match => match[1]))].sort())
      .toEqual([...markup.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]).sort())
  })
  it('shows the grain on the canvas by the zoom: none far out, all of it from just under 100%, and more of it in between', () => {
    expect([8, 40, 48, 62, 64, 512].map(ballGrainAt)).toEqual([0, 0, 0, 1, 1, 1])
    expect(ballGrainAt(51.2)).toBeGreaterThan(0)
    expect(ballGrainAt(58)).toBeGreaterThan(ballGrainAt(51.2))
    const preview = (pixelsPerU: number) => renderToStaticMarkup(<svg><PlacementPreview previewPart={ball('#B3202A')} resourceNamespace="p" pixelsPerU={pixelsPerU} /></svg>)
    expect(preview(30)).not.toContain('<filter')
    expect(preview(64)).toContain('<filter')
  })

  it('has its own resources for every ball and every picture, and uses no others', () => {
    const markup = [artwork([ball('#B3202A'), ball('#1B1B22', 19, { id: 'ball-2' })], 'canvas'), artwork([ball('#B3202A')], 'thumbnail')].join('')
    const ids = [...markup.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]), used = [...markup.matchAll(/url\(#([^)]+)\)/g)].map(match => match[1])
    expect(ids).toHaveLength(18)
    expect(new Set(ids).size).toBe(18)
    expect([...new Set(used)].sort()).toEqual([...ids].sort())
  })
})
