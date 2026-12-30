import { useTranslation } from 'react-i18next'
import type { ImageCaseSettings } from '../../../core/rendering/imageExport'
import type { KeyTag } from '../../../core/model/layout'
import { isCanonicalColor } from '../../../core/validation/layout'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import { ColorField } from '../inspector/ColorField'

/** What belongs to the case once it is drawn: which keys get one, and its colour. */
export function ImageCaseFields({ settings, color, tags, onChange }: {
  settings: ImageCaseSettings
  /** The colour it is drawn in now, chosen or not. */
  color: string
  tags: readonly KeyTag[]
  onChange: (next: ImageCaseSettings) => void
}) {
  const { t } = useTranslation()
  const toggle = (id: string, checked: boolean) => onChange({ ...settings,
    tagIds: checked ? [...settings.tagIds, id] : settings.tagIds.filter(item => item !== id) })
  return <div className="image-case-fields">
    <ChoiceGroup variant="segment" label={t('imageExport.caseRange')} value={settings.range}
      options={[{ value: 'auto', label: t('imageExport.caseRangeAuto') },
        { value: 'tags', label: t('imageExport.caseRangeTags'), disabled: tags.length === 0 }]}
      onChange={range => onChange({ ...settings, range })} />
    <p className="image-export-help">{t(tags.length === 0 ? 'imageExport.caseNoTags'
      : settings.range === 'auto' ? 'imageExport.caseRangeAutoHelp' : 'imageExport.caseRangeTagsHelp')}</p>
    {settings.range === 'tags' && <div role="group" aria-label={t('imageExport.caseTags')}>
      {tags.map(tag => <label key={tag.id} className="image-export-checkbox"><input type="checkbox" checked={settings.tagIds.includes(tag.id)}
        onChange={event => toggle(tag.id, event.target.checked)} />
        <span className="entity-dot entity-dot-tag" style={{ '--entity-color': isCanonicalColor(tag.color) ? tag.color : '#FFFFFF' } as React.CSSProperties} />
        <span className="image-case-tag-name">{tag.name || t('common.states.unnamed')}</span></label>)}
      {settings.tagIds.length === 0 && <p className="image-export-help" role="status">{t('imageExport.caseChooseTag')}</p>}
    </div>}
    <ColorField label={t('imageExport.caseColor')} value={color} disabled={false} commit={value => {
      const next = value.trim().toUpperCase()
      if (!isCanonicalColor(next)) return 'rejected'
      if (next === color) return 'noop'
      onChange({ ...settings, color: next })
      return 'committed'
    }} />
    {settings.color === undefined ? <p className="image-export-help">{t('imageExport.caseColorAutoHelp')}</p>
      : <button type="button" className="image-case-color-reset" onClick={() => onChange({ ...settings, color: undefined })}>
        {t('imageExport.caseColorReset')}</button>}
  </div>
}
