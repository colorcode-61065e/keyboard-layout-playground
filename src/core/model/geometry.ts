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

export interface KeyShape {
  primary: RectSize
  secondary?: SecondaryRect
  stepped: boolean
}
