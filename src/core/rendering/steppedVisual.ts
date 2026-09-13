import type { KeyShape, Point, SecondaryRect } from '../model/geometry'
import { mixColor } from './color'
import { normalizeLightDirection } from './profileVisual'
import { computeSilhouette } from './silhouette'
import type { KeySilhouette, RenderTokens, SteppedVisual } from './types'

function primaryOnly(shape: KeyShape): KeyShape {
  return { primary: { ...shape.primary }, stepped: false }
}

function translateSilhouette(shape: KeySilhouette, offset: Point): KeySilhouette {
  const point = (value: Point) => ({ x: value.x + offset.x, y: value.y + offset.y })
  return { ...shape,
    contours: shape.contours.map(contour => contour.map(point)),
    roundedContours: shape.roundedContours.map(contour => contour.map(corner => ({
      entry: point(corner.entry), corner: point(corner.corner), exit: point(corner.exit),
    }))),
  }
}

function secondaryOnly(secondary: SecondaryRect): KeyShape {
  return { primary: { width: secondary.width, height: secondary.height }, stepped: false }
}

function lowerExtendsBeyondPrimary(shape: KeyShape, secondary: SecondaryRect): boolean {
  return secondary.offsetX < 0 || secondary.offsetY < 0
    || secondary.offsetX + secondary.width > shape.primary.width
    || secondary.offsetY + secondary.height > shape.primary.height
}

export function computeSteppedVisual(shape: KeyShape, effectiveColor: string, upperColor: string,
  capInset: number, outerRadius: number, tokens: RenderTokens): SteppedVisual | undefined {
  const secondary = shape.secondary
  const spec = tokens.stepped
  if (!shape.stepped || secondary === undefined) return undefined
  const upperShape = computeSilhouette(primaryOnly(shape), capInset, capInset, outerRadius)
  const lowerShape = translateSilhouette(
    computeSilhouette(secondaryOnly(secondary), capInset, capInset, outerRadius),
    { x: secondary.offsetX, y: secondary.offsetY },
  )
  const light = normalizeLightDirection(tokens.lighting.direction)
  const wallOffset = { x: -light.x * Math.max(0, spec.depthX), y: -light.y * Math.max(0, spec.depthY) }
  const wallVisible = lowerExtendsBeyondPrimary(shape, secondary)
    && upperShape.contours.length > 0 && (wallOffset.x !== 0 || wallOffset.y !== 0)
  const lowerPlaneColor = mixColor(effectiveColor, '#000000', spec.wallShadowStrength)
  return {
    lowerShape,
    lowerColor: lowerPlaneColor,
    upperShape,
    upperColor,
    ...(wallVisible ? { stepWall: { shape: upperShape,
      color: lowerPlaneColor, offset: wallOffset } } : {}),
  }
}

export function primaryVisualShape(shape: KeyShape, stepped: SteppedVisual | undefined): KeyShape {
  return stepped === undefined ? shape : primaryOnly(shape)
}
