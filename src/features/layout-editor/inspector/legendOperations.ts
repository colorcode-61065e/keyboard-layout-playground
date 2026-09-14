import type { KeyPropertyOperation } from '../../../core/editor/propertyTransaction'
import type { Key, KeyLegend, LegendPosition } from '../../../core/model/layout'

const operation = (keyId: string, update: (key: Key) => Key): KeyPropertyOperation => ({ keyId, update })

function withoutPosition<T>(source: Partial<Record<LegendPosition, T>>, position: LegendPosition) {
  const next = { ...source }
  delete next[position]
  return next
}

function withoutOptionalPosition<T>(source: Partial<Record<LegendPosition, T>> | undefined,
  position: LegendPosition): Partial<Record<LegendPosition, T>> | undefined {
  if (source === undefined) return undefined
  const next = withoutPosition(source, position)
  return Object.keys(next).length === 0 ? undefined : next
}

function withLegend(key: Key, legend: KeyLegend): Key {
  return { ...key, legend }
}

export function setLegendText(keyId: string, position: LegendPosition, text: string): KeyPropertyOperation {
  return operation(keyId, key => {
    const currentText = key.legend.text[position]
    const currentHtml = key.legend.kleHtml?.[position]
    if (currentText === text || (currentText === undefined && text === '' && currentHtml === undefined)) return key
    const nextText = text === '' ? withoutPosition(key.legend.text, position)
      : { ...key.legend.text, [position]: text }
    const nextHtml = withoutOptionalPosition(key.legend.kleHtml, position)
    const legend = { ...key.legend, text: nextText }
    if (nextHtml === undefined) delete legend.kleHtml
    else legend.kleHtml = nextHtml
    return withLegend(key, legend)
  })
}

export function setLegendDefaultColor(keyId: string, color: string | undefined): KeyPropertyOperation {
  return operation(keyId, key => {
    const legend = { ...key.legend }
    if (color === undefined) delete legend.defaultColor
    else legend.defaultColor = color
    return withLegend(key, legend)
  })
}

export function setLegendPositionColor(keyId: string, position: LegendPosition,
  color: string | undefined): KeyPropertyOperation {
  return operation(keyId, key => withLegend(key, { ...key.legend,
    colors: color === undefined ? withoutPosition(key.legend.colors, position)
      : { ...key.legend.colors, [position]: color } }))
}

export function setLegendDefaultSize(keyId: string, size: number | undefined): KeyPropertyOperation {
  return operation(keyId, key => {
    const legend = { ...key.legend }
    if (size === undefined) delete legend.defaultSize
    else legend.defaultSize = size
    return withLegend(key, legend)
  })
}

export function setLegendPositionSize(keyId: string, position: LegendPosition,
  size: number | undefined): KeyPropertyOperation {
  return operation(keyId, key => withLegend(key, { ...key.legend,
    sizes: size === undefined ? withoutPosition(key.legend.sizes, position)
      : { ...key.legend.sizes, [position]: size } }))
}

export function clearLegendPosition(keyId: string, position: LegendPosition): KeyPropertyOperation {
  return operation(keyId, key => {
    const legend = { ...key.legend,
      text: withoutPosition(key.legend.text, position),
      colors: withoutPosition(key.legend.colors, position),
      sizes: withoutPosition(key.legend.sizes, position),
    }
    const nextHtml = withoutOptionalPosition(key.legend.kleHtml, position)
    if (nextHtml === undefined) delete legend.kleHtml
    else legend.kleHtml = nextHtml
    return withLegend(key, legend)
  })
}
