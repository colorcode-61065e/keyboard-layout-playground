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

/** A circle in the middle of the Primary Rectangle; it may be larger than that. */
export interface Circle {
  diameter: number
}

export interface KeyShape {
  primary: RectSize
  secondary?: SecondaryRect
  stepped: boolean
}
