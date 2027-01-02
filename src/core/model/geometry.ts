export interface Point {
  x: number
  y: number
}

export interface RectSize {
  width: number
  height: number
}

export interface SecondaryRect extends RectSize {
  offsetX: number
  offsetY: number
}

/** A circle in the middle of the Primary Rectangle, or `offset` away from there; it may reach out of that. */
export interface Circle {
  diameter: number
  /** In Local coordinates: it turns with the rectangle. */
  offset?: Point
}

export interface KeyShape {
  primary: RectSize
  secondary?: SecondaryRect
  stepped: boolean
}
