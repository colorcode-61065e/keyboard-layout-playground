import { anglesAlmostEqual, normalizeDegrees } from '../../geometry/angle'
import { addPoints, pointsAlmostEqual, rotatePoint, subtractPoints } from '../../geometry/point'
import type { Key, KeyboardLayout } from '../../model/layout'
import { LEGEND_POSITIONS } from '../../model/layout'
import { deserializeKleSerializedData } from './deserializer'
import { encoderLabel, encodersOf } from './encoder'
import { normalizeKle } from './normalize'
import { encodeKleLegend, initialKleLegendState } from './legendExport'
import type { KleChannel, KleExportIssue, KleExportPolicy, KleLegendLoss } from './types'

function geometry(key: Key): { r: number; rx: number; ry: number; x?: number; y?: number } {
  const source = key.kleRoundTrip?.originalPosition
  const origin = key.kleRoundTrip?.originalRotation
  const fallback = { r: normalizeDegrees(key.rotation), rx: key.position.x, ry: key.position.y }
  if (!source || !origin || ![source.x, source.y, origin.x, origin.y, origin.angle].every(Number.isFinite)) return fallback
  const world = addPoints(origin, rotatePoint(subtractPoints(source, origin), origin.angle))
  if (!pointsAlmostEqual(world, key.position) || !anglesAlmostEqual(origin.angle, key.rotation)) return fallback
  const candidate = { r: origin.angle, rx: origin.x, ry: origin.y, x: source.x - origin.x, y: source.y - origin.y }
  try {
    // Subtraction/addition through serialized offsets must also preserve the original geometry.
    const expanded = normalizeKle(deserializeKleSerializedData([[candidate, '']])).layout.keys[0]
    if (pointsAlmostEqual(expanded.position, key.position) && anglesAlmostEqual(expanded.rotation, key.rotation)) return candidate
  } catch { /* Invalid compatibility values cannot override valid current geometry. */ }
  return fallback
}

/** Only the five explicitly supported truthy channels are tracked, not a second deserializer. */
export function serializeKle(layout: KeyboardLayout, issues: KleExportIssue[]): { data: unknown[]; policy: KleExportPolicy } {
  const channels: Record<KleChannel, string[]> = { profile: [], color: [], mount: [], brand: [], type: [] }
  layout.keys.forEach(key => {
    const style = key.keycapStyle
    if (style.profile !== 'JEWEL' && style.profileRow !== undefined && !Number.isSafeInteger(style.profileRow)) {
      throw new RangeError('KLE profile row must be a safe integer')
    }
    channels.profile.push(style.profile === 'JEWEL' ? '' : style.profile + (style.profileRow === undefined ? '' : ` R${style.profileRow}`))
    channels.color.push(style.profile === 'JEWEL' ? style.baseColor : style.color)
    channels.mount.push(key.switchMount === 'mx' ? 'cherry' : key.switchMount === 'alps' ? 'alps' : '')
    channels.brand.push(key.kleSemantic?.switchBrand ?? '')
    channels.type.push(key.kleSemantic?.switchType ?? '')
  })
  const order: readonly KleChannel[] = ['profile', 'color', 'mount', 'brand', 'type']
  const dropped = order.filter(channel => {
    let nonempty = channel === 'color' // KLE's initial color is already nonempty.
    return channels[channel].some(value => {
      if (value === '') return nonempty
      nonempty = true
      return false
    })
  })
  const metadata = { name: layout.metadata.name,
    ...(layout.metadata.author === undefined ? {} : { author: layout.metadata.author }),
    ...(layout.metadata.description === undefined ? {} : { notes: layout.metadata.description }),
    backcolor: layout.appearance.backgroundColor,
    ...(layout.kleSemantic?.background === undefined ? {} : { background: layout.kleSemantic.background }),
    ...(layout.kleSemantic?.radii === undefined ? {} : { radii: layout.kleSemantic.radii }),
  }
  const data: unknown[] = [metadata]
  const policy: KleExportPolicy = { dropped, legends: [] }
  const legends: KleLegendLoss[] = []
  const sticky = { profile: '', color: '#cccccc', mount: '', brand: '', type: '', ghost: false }
  let legendState = initialKleLegendState()
  layout.keys.forEach((key, index) => {
    const warn = (code: string, path: string, message: string) => issues.push({ severity: 'warning', code: `kle.export.${code}`,
      path: `keys[${index}].${path}`, entityId: key.id, message })
    const style = key.keycapStyle
    if (style.profile === 'JEWEL') warn('jewel_loss', 'keycapStyle', 'KLE retains baseColor but cannot retain JEWEL identity, profile row or stoneColor.')
    if (key.switchMount !== undefined && !['mx', 'alps'].includes(key.switchMount)) {
      warn('switch_mount_loss', 'switchMount', 'This Switch Mount cannot be expressed by KLE and is omitted.')
    }
    for (const channel of dropped) {
      const changed = channel === 'profile' ? style.profile !== 'JEWEL' && (style.profile !== 'DSA' || style.profileRow !== undefined)
        : channel === 'color' ? channels.color[index].toUpperCase() !== '#CCCCCC'
          : channels[channel][index] !== ''
      if (changed) warn(`channel_${channel}_loss`, channel === 'profile' || channel === 'color' ? 'keycapStyle'
        : channel === 'mount' ? 'switchMount' : `kleSemantic.switch${channel === 'brand' ? 'Brand' : 'Type'}`,
      `The ${channel} channel cannot clear its persistent state in this Key order; the entire channel is omitted.`)
    }
    for (const p of LEGEND_POSITIONS) {
      if (key.legend.text[p] !== undefined && key.legend.kleHtml?.[p] !== undefined && key.legend.text[p] !== key.legend.kleHtml[p]) {
        warn('legend_html_loss', `legend.kleHtml.${p}`, 'Formal text takes priority over different compatibility HTML.')
      }
    }
    const encoded = encodeKleLegend(key, index, issues, legendState)
    legendState = encoded.state
    legends.push(encoded.loss)
    const g = geometry(key)
    const secondary = key.shape.secondary
    const ghost = key.kleSemantic?.ghost ?? false
    const properties: Record<string, unknown> = {
      r: g.r, rx: g.rx, ry: g.ry,
      ...(g.x ? { x: g.x } : {}), ...(g.y ? { y: g.y } : {}),
      ...(secondary || key.shape.primary.width !== 1 ? { w: key.shape.primary.width } : {}),
      ...(secondary || key.shape.primary.height !== 1 ? { h: key.shape.primary.height } : {}),
      ...(secondary ? { x2: secondary.offsetX, y2: secondary.offsetY, w2: secondary.width, h2: secondary.height } : {}),
      ...(key.shape.stepped ? { l: true } : {}), ...(key.kleSemantic?.nub ? { n: true } : {}),
      ...(key.kleSemantic?.decal ? { d: true } : {}),
    }
    if (ghost !== sticky.ghost) { properties.g = ghost; sticky.ghost = ghost }
    const emit = (channel: KleChannel, property: string,
      equal: (left: string, right: string) => boolean = (left, right) => left === right) => {
      const value = channels[channel][index]
      if (dropped.includes(channel) || value === '' || equal(value, sticky[channel])) return
      properties[property] = value
      sticky[channel] = value
    }
    emit('profile', 'p')
    emit('color', 'c', (left, right) => left === right
      || (/^#[0-9a-fA-F]{6}$/.test(left) && /^#[0-9a-fA-F]{6}$/.test(right) && left.toUpperCase() === right.toUpperCase()))
    emit('mount', 'sm')
    emit('brand', 'sb')
    emit('type', 'st')
    Object.assign(properties, encoded.properties)
    data.push([properties, encoded.label])
  })
  encodersOf(layout).forEach((part, index) => {
    const { width, height } = part.shape.primary
    data.push([{ r: normalizeDegrees(part.rotation), rx: part.position.x, ry: part.position.y,
      ...(width === 1 ? {} : { w: width }), ...(height === 1 ? {} : { h: height }),
      ...(index === 0 && sticky.ghost ? { g: false } : {}), a: 4 }, encoderLabel(index)])
  })
  policy.legends = legends
  return { data, policy }
}
