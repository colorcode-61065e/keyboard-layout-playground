import { anglesAlmostEqual } from '../../geometry/angle'
import { pointsAlmostEqual } from '../../geometry/point'
import { LEGEND_POSITIONS } from '../../model/layout'
import type { Key, KeyboardLayout, KeyLegend } from '../../model/layout'
import type { KleExportPolicy, KleLegendLoss } from './types'

function color(value: string): string {
  return value.length === 7 && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : value
}

/** Comparison reads model attributes, independently of JSON/property emission. */
export function kleLegendProjection(legend: KeyLegend, loss?: KleLegendLoss): unknown {
  const defaultColor = color(legend.defaultColor ?? '#000000')
  const defaultSize = legend.defaultSize ?? 3
  return [defaultColor, defaultSize, LEGEND_POSITIONS.map((position, index) => {
    const payload = legend.text[position] ?? legend.kleHtml?.[position] ?? ''
    const c = loss?.colors.includes(index) ? undefined : legend.colors[position]
    const s = loss?.sizes.includes(index) ? undefined : legend.sizes[position]
    return [payload, c === undefined || color(c) === defaultColor ? null : color(c),
      s === undefined || s === defaultSize ? null : s]
  })]
}

function secondary(key: Key): unknown {
  const s = key.shape.secondary
  return s === undefined || (s.offsetX === 0 && s.offsetY === 0
    && s.width === key.shape.primary.width && s.height === key.shape.primary.height)
    ? null : [s.offsetX, s.offsetY, s.width, s.height]
}

function attributes(key: Key, index: number, reuse: boolean, policy?: KleExportPolicy): unknown {
  const dropped = policy?.dropped ?? []
  const generatedExpectation = !reuse && policy !== undefined
  const style = key.keycapStyle
  const kle = key.kleSemantic
  const jewel = style.profile === 'JEWEL'
  const profileDropped = generatedExpectation && (jewel || dropped.includes('profile'))
  const mount = generatedExpectation && (dropped.includes('mount') || !['mx', 'alps'].includes(key.switchMount ?? ''))
    ? undefined : key.switchMount
  return [
    key.shape.primary.width, key.shape.primary.height, secondary(key), key.shape.stepped,
    profileDropped ? 'DSA' : style.profile, profileDropped ? null : style.profileRow ?? null,
    color(generatedExpectation && dropped.includes('color') ? '#CCCCCC' : jewel ? style.baseColor : style.color),
    mount ?? null,
    generatedExpectation && dropped.includes('brand') ? '' : kle?.switchBrand ?? '',
    generatedExpectation && dropped.includes('type') ? '' : kle?.switchType ?? '',
    kle?.nub ?? false, kle?.ghost ?? false, kle?.decal ?? false,
    kleLegendProjection(key.legend, policy?.legends[index]),
    // Reuse additionally observes both formal text and compatibility HTML independently.
    reuse ? LEGEND_POSITIONS.map(p => [key.legend.text[p] ?? null, key.legend.kleHtml?.[p] ?? null]) : null,
  ]
}

export function sameKleMeaning(actual: KeyboardLayout, expected: KeyboardLayout,
  mode: 'reuse' | 'final', policy?: KleExportPolicy): boolean {
  const metadata = (layout: KeyboardLayout) => [layout.metadata.name, layout.metadata.author ?? '',
    layout.metadata.description ?? '', color(layout.appearance.backgroundColor),
    layout.kleSemantic?.background ?? null, layout.kleSemantic?.radii ?? '']
  if (JSON.stringify(metadata(actual)) !== JSON.stringify(metadata(expected)) || actual.keys.length !== expected.keys.length) return false
  return actual.keys.every((key, index) => {
    const target = expected.keys[index]
    return pointsAlmostEqual(key.position, target.position) && anglesAlmostEqual(key.rotation, target.rotation)
      && JSON.stringify(attributes(key, index, mode === 'reuse')) === JSON.stringify(attributes(target, index, mode === 'reuse', policy))
  })
}
