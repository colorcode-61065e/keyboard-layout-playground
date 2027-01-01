import type { DefaultKeyOptions } from '../../../core/model/defaults'
import { KEY_PITCH_17MM } from './presets'

/** The pitches a key set and a template are made at. UI-only: the model has no pitch. */
export type KeyPitch = '1u' | '17mm' | '16mm'
/** In the order of the choices. */
export const KEY_PITCHES: readonly KeyPitch[] = ['1u', '17mm', '16mm']
export const KEY_PITCH_SCALE: Record<KeyPitch, number> = { '1u': 1, '17mm': KEY_PITCH_17MM, '16mm': .84 }

/** A length at the 1u pitch, to the six decimals of TOML, so that a product's error cannot keep keys from forming a [[run]]. */
export const scaleToPitch = (value: number, pitch: KeyPitch) => Number((value * KEY_PITCH_SCALE[pitch]).toFixed(6))

/** The pitch, not each width, decides the kind of key. */
export const keyKindAtPitch = (pitch: KeyPitch): Required<Pick<DefaultKeyOptions, 'profile' | 'switchMount'>> =>
  pitch === '1u' ? { profile: 'DSA', switchMount: 'mx' } : { profile: 'LAK', switchMount: 'choc-v2' }
