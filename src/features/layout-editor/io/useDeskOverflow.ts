import { useEffect, useState } from 'react'
import type { KeyboardLayout } from '../../../core/model/layout'
import { prepareImageExport } from '../../../core/rendering/imageExport'
import type { ImageExportSettings } from '../../../core/rendering/imageExport'
import { loadImageParts } from './imageExportParts'

/** No text is measured for it. */
const NO_FONT = { fontFamily: 'sans-serif', fontWeight: 400, fontStyle: 'normal' } as const

/** Whether the keyboard or the mouse reaches past the desk mat. False until it is known, and without a desk. */
export function useDeskOverflow(layout: KeyboardLayout, settings: ImageExportSettings): boolean {
  const [overflows, setOverflows] = useState(false)
  const shown = settings.desk?.show === true
  useEffect(() => {
    if (!shown) return
    let live = true
    loadImageParts(settings).then(parts => {
      if (!live) return
      const prepared = prepareImageExport(layout, { ...settings, showLegends: false }, NO_FONT, parts)
      setOverflows('visual' in prepared && prepared.desk?.overflows === true)
      // Making the image says that the code did not load.
    }, () => {})
    return () => { live = false }
  }, [shown, layout, settings])
  return shown && overflows
}
