import { useTranslation } from 'react-i18next'
import { DESK_ASPECT_RATIOS, DESK_COLORS, DESK_MATS } from '../../../core/rendering/imageExport'
import type { ImageDeskSettings } from '../../../core/rendering/imageExport'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'

/** What a desk has in place of the padding, the background and the aspect ratio of a plain image. */
export function ImageDeskFields({ settings, overflows, onChange }: {
  settings: ImageDeskSettings
  overflows: boolean
  onChange: (next: ImageDeskSettings) => void
}) {
  const { t } = useTranslation()
  return <>
    <ChoiceGroup variant="segment" className="image-desk-four" label={t('imageExport.deskColor')} value={settings.color}
      options={DESK_COLORS.map(value => ({ value, label: t(`imageExport.deskColors.${value}`) }))}
      onChange={color => onChange({ ...settings, color })} />
    <ChoiceGroup variant="segment" className="image-desk-four" label={t('imageExport.deskMat')} value={settings.mat}
      options={DESK_MATS.map(value => { const [width, depth] = value.split('x'); return { value, label: `${width} × ${depth}`, ariaLabel: `${width} × ${depth} mm` } })}
      onChange={mat => onChange({ ...settings, mat })} />
    <p className="image-export-help">{t('imageExport.deskMatHelp')}</p>
    <div><label className="image-export-checkbox"><input type="checkbox" checked={settings.mouse}
      onChange={event => onChange({ ...settings, mouse: event.target.checked })} /> {t('imageExport.deskMouse')}</label>
    <div role="status">{overflows && <p className="image-export-help image-export-limit-warning">
      {t(settings.mouse ? 'imageExport.deskOverflow' : 'imageExport.deskOverflowNoMouse')}</p>}</div></div>
    <ChoiceGroup variant="segment" label={t('imageExport.aspectRatio')} value={settings.aspectRatio}
      options={DESK_ASPECT_RATIOS.map(value => ({ value, label: value }))}
      onChange={aspectRatio => onChange({ ...settings, aspectRatio })} />
  </>
}
