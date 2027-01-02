import { LEGEND_POSITIONS } from '../../model/layout'
import type { Encoder, Key, KeyboardLayout } from '../../model/layout'

/**
 * VIA writes a knob as a key whose centre legend is `e0`, `e1`, …: the number of the encoder. Vial's `e` alone
 * is not one. Returns the number.
 */
export function encoderNumber(centreLegend: string | undefined): number | undefined {
  const match = /^e([0-9]+)$/.exec(centreLegend ?? '')
  return match === null || match[0] !== centreLegend ? undefined : Number(match[1])
}

/** The only parts that KLE JSON can hold. */
export function encodersOf(layout: Pick<KeyboardLayout, 'parts'>): Encoder[] {
  return layout.parts.filter(part => part.kind === 'encoder')
}

export const CENTRE_SLOT = LEGEND_POSITIONS.indexOf('center')

/** An ordinary key that KLE Import would read as a knob. */
export function keyReadAsEncoder(key: Key): number | undefined {
  return encoderNumber(key.legend.text.center ?? key.legend.kleHtml?.center)
}

/** The label of a knob at `a: 4`, where the tenth field is the centre and the first, the top left, stays empty. */
export function encoderLabel(number: number): string {
  return '\n'.repeat(9) + `e${number}`
}
