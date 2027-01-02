import { snapScalar } from '../geometry/snap'
import { mmToU, uToMm } from '../units/measurement'
import type { RectSize } from './geometry'
import type { Trackball } from './layout'

/** In mm: sizes that were the same there stay the same after a value went through u, or through six decimals of TOML. */
const SAME_MM = 1e-3
const sameMm = (u: number, mm: number) => Math.abs(uToMm(u) - mm) < SAME_MM

/** The balls in use, and the square base, in u, that goes with each. */
const BASE_GUIDE: readonly (readonly [ballMm: number, base: number])[] = [[34, 2.5], [25, 2], [19, 1.75], [14, 1], [12, 1], [10, 1]]
export const BALL_DIAMETERS_MM: readonly number[] = BASE_GUIDE.map(([ball]) => ball)
const OTHER_BALL = { marginMm: 15, step: .25 }

/** The base that goes with a ball: a guide for the eye, not the size of a real housing. */
export function trackballBaseGuide(diameter: number): RectSize {
  const known = BASE_GUIDE.find(([ball]) => sameMm(diameter, ball))
  const side = known ? known[1] : snapScalar(diameter + mmToU(OTHER_BALL.marginMm), OTHER_BALL.step)
  return { width: side, height: side }
}

/** A base exactly as large as the ball stands for a ball without one, and is not drawn. */
export function trackballHasBase({ shape: { primary }, circle }: Pick<Trackball, 'shape' | 'circle'>): boolean {
  const ball = uToMm(circle.diameter)
  return !sameMm(primary.width, ball) || !sameMm(primary.height, ball)
}

/** About the sizes of the real boards. What a layout keeps is the size and the name, not the type. */
export const BOARD_TYPES = [
  { id: 'pro-micro', widthMm: 18, heightMm: 33, label: 'Pro Micro' },
  { id: 'xiao', widthMm: 18, heightMm: 21, label: 'XIAO' },
  { id: 'rp2040-zero', widthMm: 18, heightMm: 23.5, label: 'RP2040-Zero' },
  { id: 'pico', widthMm: 21, heightMm: 51, label: 'Pico' },
] as const
export type BoardType = (typeof BOARD_TYPES)[number]

export function boardTypeOf({ width, height }: RectSize): BoardType | undefined {
  return BOARD_TYPES.find(type => sameMm(width, type.widthMm) && sameMm(height, type.heightMm))
}
