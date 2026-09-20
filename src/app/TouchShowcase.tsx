import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { EditorViewport } from '../features/layout-editor/viewport/EditorViewport'
import { createInitialLayout } from './initialLayout'

export function TouchShowcase() {
  const { t } = useTranslation()
  const layout = useMemo(() => createInitialLayout(), [])
  return <main className="touch-showcase">
    <header>
      <p>{t('showcase.touch.eyebrow')}</p>
      <h1>{t('showcase.touch.title')}</h1>
      <p>{t('showcase.touch.status')}</p>
      <p>{t('showcase.touch.intro')}</p>
    </header>
    <section aria-labelledby="touch-review-heading">
      <h2 id="touch-review-heading">{t('showcase.touch.review')}</h2>
      <ul>
        <li>{t('showcase.touch.singleKeyMove')}</li>
        <li>{t('showcase.touch.selectionMove')}</li>
        <li>{t('showcase.touch.groupMove')}</li>
        <li>{t('showcase.touch.oneFingerMarquee')}</li>
        <li>{t('showcase.touch.twoFingerPan')}</li>
        <li>{t('showcase.touch.pinch')}</li>
        <li>{t('showcase.touch.combined')}</li>
        <li>{t('showcase.touch.movePreempt')}</li>
        <li>{t('showcase.touch.marqueePreempt')}</li>
        <li>{t('showcase.touch.controlPreempt')}</li>
        <li>{t('showcase.touch.continuePan')}</li>
        <li>{t('showcase.touch.restartPinch')}</li>
        <li>{t('showcase.touch.placement')}</li>
        <li>{t('showcase.touch.returnToMarquee')}</li>
      </ul>
      <p className="touch-showcase-boundary">{t('showcase.touch.boundary')}</p>
    </section>
    <EditorViewport layout={layout} label={t('showcase.touch.editorLabel')}
      initialSelection={{ selectedKeyIds: ['key-0-0', 'key-0-1'], activeKeyId: 'key-0-1' }}
      showInspector showMoveStatus showTransformStatus showLifecycleStatus showTouchStatus />
  </main>
}
