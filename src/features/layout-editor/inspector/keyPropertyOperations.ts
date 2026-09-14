import type { KeyPropertyOperation } from '../../../core/editor/propertyTransaction'
import { normalizeDegrees } from '../../../core/geometry/angle'
import { createDefaultJewelStyle } from '../../../core/model/defaults'
import type { Key, StandardKeycapProfile, SwitchMount } from '../../../core/model/layout'

export type PositionAxis = 'x' | 'y'
export type SizeField = 'width' | 'height'
export type SecondaryField = 'offsetX' | 'offsetY' | 'width' | 'height'
export type JewelColorField = 'baseColor' | 'stoneColor'

const operation = (keyId: string, update: (key: Key) => Key): KeyPropertyOperation => ({ keyId, update })

export function setKeyPosition(keyId: string, axis: PositionAxis, value: number): KeyPropertyOperation {
  return operation(keyId, key => ({ ...key, position: { ...key.position, [axis]: value } }))
}

export function setPrimarySize(keyId: string, field: SizeField, value: number): KeyPropertyOperation {
  return operation(keyId, key => ({ ...key, shape: { ...key.shape,
    primary: { ...key.shape.primary, [field]: value } } }))
}

export function addSecondary(keyId: string): KeyPropertyOperation {
  return operation(keyId, key => key.shape.secondary ? key : ({ ...key, shape: { ...key.shape,
    secondary: { offsetX: 0, offsetY: 0, ...key.shape.primary } } }))
}

export function removeSecondary(keyId: string): KeyPropertyOperation {
  return operation(keyId, key => {
    if (!key.shape.secondary) return key
    const shape = { ...key.shape }
    delete shape.secondary
    return { ...key, shape }
  })
}

export function setSecondaryValue(keyId: string, field: SecondaryField, value: number): KeyPropertyOperation {
  return operation(keyId, key => key.shape.secondary === undefined ? key : ({ ...key,
    shape: { ...key.shape, secondary: { ...key.shape.secondary, [field]: value } } }))
}

export function setStepped(keyId: string, stepped: boolean): KeyPropertyOperation {
  return operation(keyId, key => ({ ...key, shape: { ...key.shape, stepped } }))
}

export function setAbsoluteRotation(keyId: string, rotation: number): KeyPropertyOperation {
  return operation(keyId, key => ({ ...key, rotation: normalizeDegrees(rotation) }))
}

export function setProfile(keyId: string, profile: StandardKeycapProfile | 'JEWEL'): KeyPropertyOperation {
  return operation(keyId, key => {
    const previous = key.keycapStyle
    if (previous.profile === profile) return key
    if (profile === 'JEWEL') return { ...key, keycapStyle: {
      profile: 'JEWEL', baseColor: previous.profile === 'JEWEL' ? previous.baseColor : previous.color,
      stoneColor: previous.profile === 'JEWEL' ? previous.stoneColor : createDefaultJewelStyle().stoneColor,
      ...(previous.profileRow === undefined ? {} : { profileRow: previous.profileRow }),
    } }
    return { ...key, keycapStyle: {
      profile, color: previous.profile === 'JEWEL' ? previous.baseColor : previous.color,
      ...(previous.profileRow === undefined ? {} : { profileRow: previous.profileRow }),
    } }
  })
}

export function setProfileRow(keyId: string, profileRow: number | undefined): KeyPropertyOperation {
  return operation(keyId, key => {
    const style = { ...key.keycapStyle }
    if (profileRow === undefined) delete style.profileRow
    else style.profileRow = profileRow
    return { ...key, keycapStyle: style }
  })
}

export function setStandardColor(keyId: string, color: string): KeyPropertyOperation {
  return operation(keyId, key => key.keycapStyle.profile === 'JEWEL' ? key : ({ ...key,
    keycapStyle: { ...key.keycapStyle, color } }))
}

export function setJewelColor(keyId: string, field: JewelColorField, color: string): KeyPropertyOperation {
  return operation(keyId, key => key.keycapStyle.profile !== 'JEWEL' ? key : ({ ...key,
    keycapStyle: { ...key.keycapStyle, [field]: color } }))
}

export function setSwitchMount(keyId: string, switchMount: SwitchMount | undefined): KeyPropertyOperation {
  return operation(keyId, key => {
    if (switchMount === undefined) {
      const withoutMount = { ...key }
      delete withoutMount.switchMount
      return withoutMount
    }
    return { ...key, switchMount }
  })
}
