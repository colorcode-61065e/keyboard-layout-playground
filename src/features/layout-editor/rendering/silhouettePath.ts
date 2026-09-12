import type { KeySilhouette } from '../../../core/rendering/types'

/** Encode the pure layer's rounded key contour as SVG path syntax. */
export function silhouettePath(shape: KeySilhouette): string {
  return shape.roundedContours.map(corners => {
    if (!corners.length) return ''
    return 'M ' + corners[0].entry.x + ' ' + corners[0].entry.y + ' ' +
      corners.map(c => 'L ' + c.entry.x + ' ' + c.entry.y + ' Q ' + c.corner.x + ' ' + c.corner.y + ' ' + c.exit.x + ' ' + c.exit.y).join(' ') + ' Z'
  }).join(' ')
}
