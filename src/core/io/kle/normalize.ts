import { normalizeDegrees } from '../../geometry/angle'
import { addPoints, rotatePoint, subtractPoints } from '../../geometry/point'
import { createDefaultEncoder, createDefaultLayout, createEmptyLegend } from '../../model/defaults'
import { LEGEND_POSITIONS } from '../../model/layout'
import type { Key, KeyboardLayout, KeycapStyle, KeyLegend, KLEKeySemanticData, KLELayoutSemanticData, StandardKeycapProfile, SwitchMount } from '../../model/layout'
import type { KleDeserializedKey, KleDeserializedKeyboard } from './deserializer'
import { CENTRE_SLOT, encoderNumber } from './encoder'
import type { KleImportIssue } from './types'
import type { DiagnosticValue } from '../../diagnostic'

const profiles: readonly StandardKeycapProfile[] = ['SA', 'DSA', 'DCS', 'OEM', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK']

/** Only a valid six-digit hex color has a lossless canonical case conversion. */
function color(value: string): string {
  return value.length === 7 && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : value
}

function legend(source: KleDeserializedKey): KeyLegend {
  const result = createEmptyLegend()
  result.defaultColor = color(source.defaultColor)
  result.defaultSize = source.defaultSize
  LEGEND_POSITIONS.forEach((position, index) => {
    const text = source.labels[index]
    if (text) {
      result.text[position] = text
      // These are inert strings. HTML interpretation is a future UI concern.
      result.kleHtml ??= {}
      result.kleHtml[position] = text
    }
    const overrideColor = source.colors[index]
    const overrideSize = source.sizes[index]
    if (overrideColor != null) result.colors[position] = color(overrideColor)
    if (overrideSize != null) result.sizes[position] = overrideSize
  })
  return result
}

/** KLE keeps the position before the rotation around its own origin; the model keeps the rotated top left. */
function placement(item: KleDeserializedKey) {
  const originalPosition = { x: item.x, y: item.y }
  const pivot = { x: item.rotationX, y: item.rotationY }
  return { originalPosition, pivot, rotation: normalizeDegrees(item.rotationAngle),
    position: addPoints(pivot, rotatePoint(subtractPoints(originalPosition, pivot), item.rotationAngle)) }
}

/** Typed intermediate only; state/alignment resolution belongs exclusively to deserializer.ts. */
export function normalizeKle(source: KleDeserializedKeyboard): { layout: KeyboardLayout; issues: KleImportIssue[] } {
  const issues: KleImportIssue[] = []
  const metadata = source.metadata
  const layout = createDefaultLayout({ name: metadata.name,
    ...(metadata.author === '' ? {} : { author: metadata.author }),
    ...(metadata.notes === '' ? {} : { description: metadata.notes }),
  })
  layout.appearance.backgroundColor = color(metadata.backcolor)
  function warning(code: string, path: string, message: string, entityId?: string,
    values?: Readonly<Record<string, DiagnosticValue>>) {
    issues.push({ severity: 'warning', code: `kle.${code}`, path, message,
      ...(entityId === undefined ? {} : { entityId }), ...(values === undefined ? {} : { values }) })
  }
  const encoders = source.keys.flatMap(item => {
    const number = encoderNumber(item.labels[CENTRE_SLOT] ?? undefined)
    return number === undefined ? [] : [{ number, item }]
  }).sort((a, b) => a.number - b.number)
  const readAsEncoder = new Set(encoders.map(({ item }) => item))
  layout.parts = encoders.map(({ item }, index) => {
    const { position, rotation } = placement(item)
    return { ...createDefaultEncoder({ id: `encoder-${index + 1}`, position, primary: { width: item.width, height: item.height } }),
      // VIA writes the matrix position of the push switch at the top left, when there is one.
      rotation, push: !!item.labels[0] }
  })
  layout.keys = source.keys.filter(item => !readAsEncoder.has(item)).map((item, index): Key => {
    const id = `key-${index + 1}`
    const path = `keys[${index}]`
    const style: Extract<KeycapStyle, { color: string }> = { profile: 'DSA', color: color(item.color) }
    if (item.profile !== '') {
      const match = /^(\S+)(?:\s+(.+))?$/.exec(item.profile.trim())
      const profile = profiles.find(value => value === match?.[1].toUpperCase())
      if (profile === undefined) {
        warning('unknown_profile', `${path}.keycapStyle.profile`, 'Unsupported KLE profile; using DSA. Original source is retained.', id,
          { profile: item.profile, fallback: 'DSA' })
      } else {
        style.profile = profile
        const suffix = match?.[2]
        if (suffix !== undefined) {
          const row = /^R([+-]?\d+)$/i.exec(suffix)
          const value = row === null ? NaN : Number(row[1])
          if (Number.isSafeInteger(value)) style.profileRow = value
          else {
            warning('unsupported_profile_row', `${path}.keycapStyle.profileRow`, 'KLE profile row is not a safely representable integer; retaining the base profile and original source.', id,
              { profile: style.profile, row: suffix })
          }
        }
      }
    }
    // The deserializer retains Key state separately; empty Key state uses metadata defaults.
    const mount = item.switchMount || metadata.switchMount
    let switchMount: SwitchMount | undefined
    if (mount === 'cherry') switchMount = 'mx'
    else if (mount === 'alps') switchMount = 'alps'
    else if (mount !== '') {
      switchMount = 'other'
      warning('unknown_switch_mount', `${path}.switchMount`, 'Unsupported KLE switch mount; using other. Original source is retained.', id,
        { mount, fallback: 'other' })
    }
    const semantic: KLEKeySemanticData = {}
    for (const flag of ['nub', 'ghost', 'decal'] as const) if (item[flag]) semantic[flag] = true
    const brand = item.switchBrand || metadata.switchBrand
    const type = item.switchType || metadata.switchType
    if (brand !== '') semantic.switchBrand = brand
    if (type !== '') semantic.switchType = type

    const { originalPosition, pivot, position, rotation } = placement(item)
    const redundantSecondary = item.x2 === 0 && item.y2 === 0
      && item.width2 === item.width && item.height2 === item.height
    return {
      id,
      position, rotation,
      shape: { primary: { width: item.width, height: item.height }, stepped: item.stepped,
        ...(redundantSecondary ? {} : { secondary: { offsetX: item.x2, offsetY: item.y2, width: item.width2, height: item.height2 } }),
      },
      keycapStyle: style, legend: legend(item), tagIds: [],
      ...(switchMount === undefined ? {} : { switchMount }),
      ...(Object.keys(semantic).length ? { kleSemantic: semantic } : {}),
      kleRoundTrip: { originalPosition, originalRotation: { ...pivot, angle: item.rotationAngle } },
    }
  })
  const semantic: KLELayoutSemanticData = {}
  if (metadata.radii !== '') semantic.radii = metadata.radii
  if (typeof metadata.background === 'string') semantic.background = metadata.background
  else if (metadata.background !== undefined) {
    warning('unsupported_background', 'kleSemantic.background', 'Non-string KLE background is retained only in original source.')
  }
  if (Object.keys(semantic).length) layout.kleSemantic = semantic
  return { layout, issues }
}
