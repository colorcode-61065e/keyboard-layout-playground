import type { TFunction } from 'i18next'
import { uToMm } from '../../../core/units/measurement'
import type { KeySet } from './keySets'

/** The name while a set is placed; the blank one tells its columns and rows. */
export function keySetName(set: KeySet, t: TFunction): string {
  return set.id === 'blank' ? t('palette.sets.blankSize', { columns: set.settings.columns, rows: set.settings.rows })
    : t(`palette.sets.names.${set.id}`)
}

export function keySetPlacing(set: KeySet, t: TFunction): string {
  return t('palette.sets.placing', { name: keySetName(set, t), count: set.keys.length })
}

const shownU = (value: number) => String(Number(value.toFixed(2)))
const shownMm = (value: number) => uToMm(value).toFixed(1)

/** One line: profile, switch, number of keys, and the size with the pitch applied. */
export function keySetDetail(set: KeySet, t: TFunction): string {
  const kind = set.settings.pitch === '1u' ? { profile: 'DSA', mount: 'MX' } : { profile: 'LAK', mount: 'Choc V2' }
  return t('palette.sets.detail', { ...kind, count: set.keys.length,
    width: shownU(set.width), height: shownU(set.height), widthMm: shownMm(set.width), heightMm: shownMm(set.height) })
}
