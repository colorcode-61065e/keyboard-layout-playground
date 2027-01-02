import { memo, useEffect, useId, useMemo, useRef, useState, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import { DialogHeader } from '../io/DialogHeader'
import { isDialogDismissal } from '../io/dialogDismissal'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { layoutItems } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { useDrawnTextPixels } from '../rendering/useDrawnTextPixels'
import { KEY_PITCHES, type KeyPitch } from '../palette/keyPitch'
import { LAYOUT_TEMPLATES, TEMPLATE_SECTIONS } from './layoutTemplates'
import './templates.css'

/** Drawing one takes a while: choosing a card must not draw them all again. */
const TemplatePreview = memo(function TemplatePreview({ layout, namespace, legendFont }: { layout: KeyboardLayout; namespace: string; legendFont?: LegendFontRenderSpec }) {
  const visual = useMemo(() => computeLayoutVisual(layout, { legendFont }), [layout, legendFont])
  const bounds = useMemo(() => computeSelectionBounds(layoutItems(layout))!, [layout])
  const padding = .4
  const width = bounds.maxX - bounds.minX + padding * 2, height = bounds.maxY - bounds.minY + padding * 2
  const { svg, textPixels } = useDrawnTextPixels(width, height)
  return <svg ref={svg} className="layout-template-preview" aria-hidden="true" focusable="false"
    viewBox={`${bounds.minX - padding} ${bounds.minY - padding} ${width} ${height}`}>
    <LayoutArtwork visual={visual} resourceNamespace={namespace} textPixels={textPixels} />
  </svg>
})

export function TemplateDialog({ isCurrent, replace, close, back, legendFont }: {
  isCurrent: () => boolean
  replace: (layout: KeyboardLayout) => boolean
  /** Closes the dialog and goes back to the menu it was opened from. */
  back?: () => void
  close: () => void
  legendFont?: LegendFontRenderSpec
}) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const initialFocus = useRef<HTMLButtonElement>(null)
  const composing = useRef(false)
  const applied = useRef(false)
  const [pitch, setPitch] = useState<KeyPitch>('1u')
  const [selected, setSelected] = useState<string>()
  const previews = useMemo(() => TEMPLATE_SECTIONS.map(section => ({ id: section.id,
    cards: section.templates.map(template => ({ template, layout: template.createLayout(pitch) })) })), [pitch])
  useEffect(() => { dialog.current?.showModal(); initialFocus.current?.focus() }, [])
  const leave = (next: () => void) => { if (isCurrent()) next() }
  const cancel = () => leave(close)
  const dismiss = (event: SyntheticEvent) => { if (isDialogDismissal(event)) leave(back ?? close) }
  const confirm = () => {
    if (applied.current || !isCurrent()) return
    const template = LAYOUT_TEMPLATES.find(candidate => candidate.id === selected)
    if (!template) return
    applied.current = true
    if (replace(template.createLayout(pitch))) close()
  }
  return <dialog ref={dialog} className="document-dialog template-dialog" aria-labelledby={id + '-title'}
    aria-describedby={id + '-notice'} onCancel={dismiss} onClose={dismiss}
    onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
    onKeyDownCapture={event => {
      event.stopPropagation()
      if (event.key === 'Tab' && !event.nativeEvent.isComposing) {
        const elements = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)'))
        const first = elements[0], last = elements[elements.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!composing.current && !event.nativeEvent.isComposing && event.keyCode !== 229) cancel()
      }
    }} onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
    <DialogHeader titleId={id + '-title'} title={t('document.templates.title')}
      backLabel={t('common.actions.backToMenu')} onBack={back && (() => leave(back))}
      closeLabel={t('document.dialog.closeAria')} closeRef={initialFocus} onClose={cancel} />
    <div className="document-dialog-body">
      <div className="layout-template-pitch">
        <span aria-hidden="true">{t('palette.sets.pitch')}</span>
        <ChoiceGroup variant="segment" label={t('document.templates.categories')} hideLabel value={pitch}
          options={KEY_PITCHES.map(value => ({ value, label: value }))} onChange={setPitch} />
      </div>
      <div role="radiogroup" aria-label={t('document.templates.title')}>
        {previews.map(section => <div key={section.id} className="layout-template-section" role="group" aria-labelledby={`${id}-${section.id}`}
          aria-describedby={section.id === 'products' ? id + '-products-notice' : undefined}>
          <h3 id={`${id}-${section.id}`}>{t(`document.templates.${section.id}`)}</h3>
          {section.id === 'products' && <p id={id + '-products-notice'}>{t('document.templates.productsNotice')}</p>}
          <div className="layout-template-cards">
            {section.cards.map(({ template, layout }) => <label key={template.id} className="layout-template-card">
              <span><input type="radio" name={id + '-template'} value={template.id} checked={selected === template.id}
                aria-label={`${template.labelKey ? t(template.labelKey) : template.label}, ${pitch}`}
                onChange={() => setSelected(template.id)} />{template.labelKey ? t(template.labelKey) : template.label}</span>
              <TemplatePreview layout={layout} namespace={`${id}-${template.id}`} legendFont={legendFont} />
            </label>)}
          </div>
        </div>)}
      </div>
    </div>
    <footer><p id={id + '-notice'} className="io-replacement-notice">{t('document.dialog.replacementNotice')}</p>
      <div className="document-dialog-actions"><button type="button" onClick={cancel}>{t('common.actions.cancel')}</button>
        <button type="button" className="io-confirm" disabled={!selected} onClick={confirm}>{t('document.templates.create')}</button></div></footer>
  </dialog>
}
