import { anglesAlmostEqual } from '../../geometry/angle'
import { pointsAlmostEqual } from '../../geometry/point'
import { LEGEND_POSITIONS } from '../../model/layout'
import { almostEqual } from '../../geometry/angle'
import type { KeyGeometrySnapshot } from '../../geometry/selection'
import type { Key, KeyboardLayout, KeyLegend } from '../../model/layout'
import { encodersOf, keyReadAsEncoder } from './encoder'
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

function samePlace(actual: KeyGeometrySnapshot, expected: KeyGeometrySnapshot): boolean {
  return pointsAlmostEqual(actual.position, expected.position) && anglesAlmostEqual(actual.rotation, expected.rotation)
}

/** What Import makes of the generated text: keys labelled like a knob are knobs then, sorted among them by number. */
function asRead(layout: KeyboardLayout): { keys: readonly { key: Key; index: number }[]; parts: readonly KeyGeometrySnapshot[] } {
  const all = layout.keys.map((key, index) => ({ key, index, number: keyReadAsEncoder(key) }))
  const parts = [
    ...all.flatMap(({ key, number }) => number === undefined ? [] : [{ item: key as KeyGeometrySnapshot, number }]),
    ...encodersOf(layout).map((item, number) => ({ item: item as KeyGeometrySnapshot, number })),
  ].sort((a, b) => a.number - b.number)
  return { keys: all.filter(({ number }) => number === undefined), parts: parts.map(({ item }) => item) }
}

export function sameKleMeaning(actual: KeyboardLayout, expected: KeyboardLayout,
  mode: 'reuse' | 'final', policy?: KleExportPolicy): boolean {
  const metadata = (layout: KeyboardLayout) => [layout.metadata.name, layout.metadata.author ?? '',
    layout.metadata.description ?? '', color(layout.appearance.backgroundColor),
    layout.kleSemantic?.background ?? null, layout.kleSemantic?.radii ?? '']
  if (JSON.stringify(metadata(actual)) !== JSON.stringify(metadata(expected))) return false
  const read = encodersOf(actual), written = encodersOf(expected)
  const { keys, parts } = mode === 'reuse' ? { keys: expected.keys.map((key, index) => ({ key, index })), parts: written } : asRead(expected)
  if (actual.keys.length !== keys.length || read.length !== parts.length) return false
  // The diameter and the color of a knob are in no KLE text. The push switch is only in an original one.
  if (mode === 'reuse' && read.some((part, i) => part.push !== written[i].push)) return false
  if (!read.every((part, i) => samePlace(part, parts[i])
    && almostEqual(part.shape.primary.width, parts[i].shape.primary.width)
    && almostEqual(part.shape.primary.height, parts[i].shape.primary.height))) return false
  return actual.keys.every((key, place) => {
    const { key: target, index } = keys[place]
    return samePlace(key, target)
      && JSON.stringify(attributes(key, place, mode === 'reuse')) === JSON.stringify(attributes(target, index, mode === 'reuse', policy))
  })
}
