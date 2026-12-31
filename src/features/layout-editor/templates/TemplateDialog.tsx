import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { DialogHeader } from '../io/DialogHeader'
import { isDialogDismissal } from '../io/dialogDismissal'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import type { KeyboardLayout } from '../../../core/model/layout'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { useDrawnTextPixels } from '../rendering/useDrawnTextPixels'
import { LAYOUT_TEMPLATES, LAYOUT_TEMPLATE_CATEGORIES, type LayoutTemplateCategory } from './layoutTemplates'
import './templates.css'

function TemplatePreview({ layout, namespace, legendFont }: { layout: KeyboardLayout; namespace: string; legendFont?: LegendFontRenderSpec }) {
  const visual = useMemo(() => computeLayoutVisual(layout, { legendFont }), [layout, legendFont])
  const bounds = useMemo(() => computeSelectionBounds(layout.keys)!, [layout])
  const padding = .4
  const width = bounds.maxX - bounds.minX + padding * 2, height = bounds.maxY - bounds.minY + padding * 2
  const { svg, textPixels } = useDrawnTextPixels(width, height)
  return <svg ref={svg} className="layout-template-preview" aria-hidden="true" focusable="false"
    viewBox={`${bounds.minX - padding} ${bounds.minY - padding} ${width} ${height}`}>
    <LayoutArtwork visual={visual} resourceNamespace={namespace} textPixels={textPixels} />
  </svg>
}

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
  const tabs = useRef<Array<HTMLButtonElement | null>>([])
  const [category, setCategory] = useState<LayoutTemplateCategory>('1u')
  const [selected, setSelected] = useState<string>()
  const previews = useMemo(() => LAYOUT_TEMPLATES.map(template => ({ template, layout: template.createLayout() })), [])
  const visiblePreviews = previews.filter(({ template }) => template.category === category)
  useEffect(() => { dialog.current?.showModal(); initialFocus.current?.focus() }, [])
  const leave = (next: () => void) => { if (isCurrent()) next() }
  const cancel = () => leave(close)
  const dismiss = (event: SyntheticEvent) => { if (isDialogDismissal(event)) leave(back ?? close) }
  const selectCategory = (next: LayoutTemplateCategory) => {
    if (next !== category) { setCategory(next); setSelected(undefined) }
  }
  const onTabKeyDown = (event: KeyboardEvent, index: number) => {
    let next: number
    if (event.key === 'ArrowRight') next = (index + 1) % LAYOUT_TEMPLATE_CATEGORIES.length
    else if (event.key === 'ArrowLeft') next = (index + LAYOUT_TEMPLATE_CATEGORIES.length - 1) % LAYOUT_TEMPLATE_CATEGORIES.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = LAYOUT_TEMPLATE_CATEGORIES.length - 1
    else return
    event.preventDefault()
    selectCategory(LAYOUT_TEMPLATE_CATEGORIES[next])
    tabs.current[next]?.focus()
  }
  const confirm = () => {
    if (applied.current || !isCurrent()) return
    const template = LAYOUT_TEMPLATES.find(candidate => candidate.id === selected)
    if (!template || template.category !== category) return
    applied.current = true
    if (replace(template.createLayout())) close()
  }
  return <dialog ref={dialog} className="document-dialog template-dialog" aria-labelledby={id + '-title'}
    aria-describedby={id + '-notice'} onCancel={dismiss} onClose={dismiss}
    onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
    onKeyDownCapture={event => {
      if (event.target instanceof HTMLButtonElement && event.target.getAttribute('role') === 'tab'
        && !composing.current && !event.nativeEvent.isComposing && event.keyCode !== 229) {
        onTabKeyDown(event, tabs.current.indexOf(event.target))
      }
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
      <div className="layout-template-tabs" role="tablist" aria-label={t('document.templates.categories')}>
        {LAYOUT_TEMPLATE_CATEGORIES.map((item, index) => <button key={item} ref={element => { tabs.current[index] = element }}
          type="button" role="tab" id={`${id}-tab-${item}`} aria-controls={`${id}-panel`}
          aria-selected={category === item} tabIndex={category === item ? 0 : -1}
          onClick={() => selectCategory(item)}>
          {item === '1u' ? '1u' : item === '16mm' ? '16 mm' : '17 mm'}
        </button>)}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${category}`} tabIndex={0}>
      <div className="layout-template-cards" role="radiogroup" aria-label={t('document.templates.title')}>
        {visiblePreviews.map(({ template, layout }) => <label key={template.id} className="layout-template-card">
          <span><input type="radio" name={id + '-template'} value={template.id} checked={selected === template.id}
            aria-label={`${template.labelKey ? t(template.labelKey) : template.label}, ${category === '1u' ? '1u' : category === '16mm' ? '16 mm' : '17 mm'}`}
            onChange={() => setSelected(template.id)} />{template.labelKey ? t(template.labelKey) : template.label}</span>
          <TemplatePreview layout={layout} namespace={`${id}-${template.id}`} legendFont={legendFont} />
        </label>)}
      </div>
      </div>
    </div>
    <footer><p id={id + '-notice'} className="io-replacement-notice">{t('document.dialog.replacementNotice')}</p>
      <div className="document-dialog-actions"><button type="button" onClick={cancel}>{t('common.actions.cancel')}</button>
        <button type="button" className="io-confirm" disabled={!selected} onClick={confirm}>{t('document.templates.create')}</button></div></footer>
  </dialog>
}
