import type { DeskColor, ImageDeskSettings } from '../../../core/rendering/imageExport'
import woodDark1x1 from '../../../shared/desk-images/wood-dark-1x1.jpg?url'
import woodDark4x3 from '../../../shared/desk-images/wood-dark-4x3.jpg?url'
import woodLight1x1 from '../../../shared/desk-images/wood-light-1x1.jpg?url'
import woodLight4x3 from '../../../shared/desk-images/wood-light-4x3.jpg?url'
import daylightBright from '../../../shared/desk-images/daylight-bright.webp?url'
import daylightDark from '../../../shared/desk-images/daylight-dark.webp?url'
import grain from '../../../shared/desk-images/grain.webp?url'
import leatherBright from '../../../shared/desk-images/leather-bright.webp?url'
import leatherDark from '../../../shared/desk-images/leather-dark.webp?url'

/** What is lighter and what is darker, as two pictures to lay over what is drawn. */
export interface OverlayPictures { readonly bright: string; readonly dark: string }
/** As data URIs. */
export interface DeskPictures {
  /** Only for a desk of wood. */
  readonly wood?: string
  readonly leather: OverlayPictures
  readonly daylight: OverlayPictures
  readonly grain: string
}

const WOOD: Partial<Record<DeskColor, { readonly square: string; readonly wide: string }>> = {
  'light-wood': { square: woodLight1x1, wide: woodLight4x3 }, 'dark-wood': { square: woodDark1x1, wide: woodDark4x3 },
}
/** The first bytes of a file of the type. */
const SIGNATURES = { 'image/jpeg': [0xFF, 0xD8, 0xFF], 'image/webp': [0x52, 0x49, 0x46, 0x46] } as const

async function dataUri(url: string, type: keyof typeof SIGNATURES, signal?: AbortSignal): Promise<string> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const bytes = await response.arrayBuffer(), start = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength))
  // A server that answers with a page for a missing file must not end up in the image.
  if (SIGNATURES[type].some((value, index) => start[index] !== value)) throw new Error(`${url} is not of the type ${type}.`)
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error(`${url} could not be read.`))
    reader.readAsDataURL(new Blob([bytes], { type }))
  })
}

/** The pictures go into the SVG itself: one that is drawn as an image loads no other file. */
export async function fetchDeskPictures(color: DeskColor, aspectRatio: ImageDeskSettings['aspectRatio'], signal?: AbortSignal): Promise<DeskPictures> {
  const pair = async (brightUrl: string, darkUrl: string) => {
    const [bright, dark] = await Promise.all([dataUri(brightUrl, 'image/webp', signal), dataUri(darkUrl, 'image/webp', signal)])
    return { bright, dark }
  }
  const [wood, leather, daylight, grainPicture] = await Promise.all([
    WOOD[color] && dataUri(aspectRatio === '1:1' ? WOOD[color].square : WOOD[color].wide, 'image/jpeg', signal),
    pair(leatherBright, leatherDark), pair(daylightBright, daylightDark), dataUri(grain, 'image/webp', signal),
  ])
  return { ...(wood ? { wood } : {}), leather, daylight, grain: grainPicture }
}
