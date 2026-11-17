import { useState } from 'react'
import { useAppLanguage } from '../shared/i18n/languageContext'
import { StudioIcon } from '../shared/ui/StudioIcon'
import { AccentPaletteComparison } from './AccentPaletteComparison'
import { ColorPickerTrigger } from '../features/layout-editor/inspector/StudioColorPicker'
import './visualDesignShowcase.css'

const colorTokens = [
  'page', 'surface', 'surface-subtle', 'text', 'text-muted', 'text-subtle', 'border', 'border-strong',
  'accent', 'accent-hover', 'accent-active', 'accent-soft', 'accent-soft-hover', 'accent-text', 'focus',
  'danger', 'danger-soft', 'danger-border', 'warning', 'warning-soft', 'warning-border', 'inverse', 'inverse-text',
] as const

const icons = ['menu', 'close', 'info', 'zoom-in', 'zoom-out', 'fit', 'undo', 'redo', 'copy', 'paste', 'duplicate', 'delete'] as const
type IconName = typeof icons[number]

const copy = {
  en: {
    title: 'Phase 15D · Visual Design', status: 'Phase 15D-A / B / C approved · Phase 15D complete · Joined segmented adopted',
    intro: 'Quiet Utility + Purple Accent. A restrained visual language for editing controls while the keyboard artwork remains the visual focus.',
    review: 'The Joined segmented Transform control is adopted in Production. Phase 15D-C passed user review.', editor: 'Open Production Editor',
    sections: ['Concept', 'Color tokens', 'Before / after Accent', 'Surface hierarchy', 'Spacing / radius / shadow', 'Buttons', 'Icons', 'Forms', 'Tabs', 'Cards', 'Details / disclosure', 'Tooltip', 'Warning / Error', 'Dialog specimen', 'Canvas HUD specimen', 'Accent color comparison', 'Transform mode control comparison'],
    concept: 'Neutral chrome carries the layout. Purple marks interaction, selection, and primary actions. Red and amber keep their safety meaning.',
    current: 'Before 15D-B', candidate: 'Production 15D-B', blueSelected: 'Blue selected', purpleFocus: 'Purple focus / primary', purpleSelected: 'Purple selected', purplePrimary: 'Purple primary',
    page: 'Page · workspace background', surface: 'Surface · Inspector, Palette, regular panel', subtle: 'Subtle · secondary section', floating: 'Floating · menu, fine controls, dialog',
    spacing: '4px rhythm', radius: 'Radius', shadow: 'Shadow', compact: 'Desktop compact 36px', touch: 'Touch / precision 44px · portrait HUD chrome 40px',
    normal: 'Normal', hover: 'Hover reference', active: 'Active', selected: 'Selected', focused: 'Focus reference', disabled: 'Disabled',
    primary: 'Primary', secondary: 'Secondary', ghost: 'Ghost / icon', destructive: 'Destructive', pressed: 'Pressed',
    buttonNote: 'Selected and pressed controls pair visual state with aria-pressed or selection semantics.',
    iconNote: 'Outline · 24×24 viewBox · ~20px · currentColor · 1.75 stroke',
    iconLabels: ['Menu', 'Close', 'Info', 'Zoom in', 'Zoom out', 'Fit', 'Undo', 'Redo', 'Copy', 'Paste', 'Duplicate', 'Delete'],
    input: 'Input', select: 'Select', textarea: 'Textarea', checkbox: 'Checkbox', radio: 'Radio', invalid: 'Invalid', readonly: 'Read-only',
    formValue: 'Keyboard layout', formHint: 'Helper text remains neutral.', invalidHint: 'Enter a valid name.',
    tabOne: 'Overview', tabTwo: 'Details', tabThree: 'Settings', tabsNote: 'The selected tab uses a purple underline on a neutral surface.',
    cardTitle: 'Template / Palette card', cardDescription: 'A selectable surface without a shadow.', cardDisabled: 'Unavailable',
    closed: 'Closed details', open: 'Open details', detailBody: 'Supporting information appears on demand.',
    tooltip: 'Fit to layout', warning: 'Warning · KLE information may be lost.', error: 'Error · Export is blocked until the issue is fixed.',
    dialogTitle: 'Export layout', dialogBody: 'Choose a format and review the generated output.', dialogForm: 'Filename', dialogDetails: 'Export details', dialogDetailBody: 'Warnings and snapshot information.', cancel: 'Cancel', export: 'Export',
    hudTitle: 'Canvas controls', fine: 'Fine controls', resize: 'Resize', rotate: 'Rotate', angle: 'Angle', hudNote: 'Desktop and landscape HUD: 44px. Mobile portrait chrome: 40px with safe hit slop. Fine controls keep 44px precision targets. Multi labels use two lines when the Canvas is narrow, including landscape; the S24-class Canvas keeps Transform in the top row.',
    hudMobileMulti: 'Narrow Canvas multi · S24-class top row', hudMultiLeft: 'Rotate keys individually', hudMultiRight: 'Rotate selection', hudMultiLeftLines: ['Rotate keys', 'individually'], hudMultiRightLines: ['Rotate', 'selection'],
    transformCurrent: 'A · Current 15D-C', transformJoined: 'B · Joined segmented', transformPrevious: 'Previous', transformAdopted: 'Adopted',
    transformCurrentNote: 'Previous comparison: a subtle outer frame and separated buttons.',
    transformJoinedNote: 'Adopted in Production: the initial 15D-A Showcase treatment joins two buttons into one control.',
    specimen: 'Specimen', colorPickerSpecimen: 'Open shared color picker',
  },
  ja: {
    title: 'Phase 15D · ビジュアルデザイン', status: 'Phase 15D-A / B / C 承認済み · Phase 15D 完了 · Joined segmented 採用',
    intro: 'Quiet Utility + Purple Accent。キーボードArtworkを主役に保つ、静かな編集UIの共通言語です。',
    review: '変形モードのJoined segmentedをProductionへ採用しました。Phase 15D-Cはユーザー確認済みです。', editor: '通常Editorを開く',
    sections: ['コンセプト', 'カラートークン', 'Accent移行前後', 'Surface階層', '間隔・角丸・影', 'ボタン', 'アイコン', 'フォーム', 'タブ', 'カード', '詳細・開閉', 'ツールチップ', '警告・エラー', 'ダイアログ見本', 'Canvas HUD見本', 'アクセントカラー比較', '変形モードのボタン比較'],
    concept: 'NeutralなUIを基調とし、Purpleは操作・選択・Primary actionに使います。RedとAmberは安全上の意味を保ちます。',
    current: '15D-B適用前', candidate: 'Production 15D-B', blueSelected: 'Blueの選択状態', purpleFocus: 'PurpleのFocus / Primary', purpleSelected: 'Purpleの選択状態', purplePrimary: 'PurpleのPrimary',
    page: 'Page · 作業領域の背景', surface: 'Surface · Inspector、Palette、通常Panel', subtle: 'Subtle · 補助Section', floating: 'Floating · Menu、Fine controls、Dialog',
    spacing: '4px間隔のリズム', radius: '角丸', shadow: '影', compact: 'Desktop compact 36px', touch: 'Touch / 精密操作 44px · スマホ縦HUD 40px',
    normal: '通常', hover: 'Hover見本', active: 'Active', selected: '選択中', focused: 'Focus見本', disabled: '無効',
    primary: 'Primary', secondary: 'Secondary', ghost: 'Ghost / Icon', destructive: '削除系', pressed: '押下中',
    buttonNote: '選択・押下は色に加え、aria-pressedや選択状態でも表します。',
    iconNote: 'Outline · 24×24 viewBox · 約20px · currentColor · 1.75 stroke',
    iconLabels: ['メニュー', '閉じる', '情報', '拡大', '縮小', '全体表示', '元に戻す', 'やり直す', 'コピー', '貼り付け', '複製', '削除'],
    input: '入力', select: '選択', textarea: '複数行入力', checkbox: 'チェックボックス', radio: 'ラジオ', invalid: '不正', readonly: '読み取り専用',
    formValue: 'キーボードレイアウト', formHint: '補助文はNeutralを維持します。', invalidHint: '有効な名前を入力してください。',
    tabOne: '概要', tabTwo: '詳細', tabThree: '設定', tabsNote: '選択タブはNeutralな面にPurpleの下線を使います。',
    cardTitle: 'Template / Paletteカード', cardDescription: 'Shadowを使わない選択可能Surface。', cardDisabled: '利用不可',
    closed: '閉じた詳細', open: '開いた詳細', detailBody: '補助情報は必要なときだけ表示します。',
    tooltip: '全体を表示', warning: '警告 · KLEで情報が失われる可能性があります。', error: 'エラー · 修正するまでExportできません。',
    dialogTitle: 'レイアウトをExport', dialogBody: '形式を選び、生成した出力を確認します。', dialogForm: 'ファイル名', dialogDetails: 'Export details', dialogDetailBody: '警告とSnapshot情報。', cancel: 'キャンセル', export: 'Export',
    hudTitle: 'Canvas操作', fine: '詳細調整', resize: 'サイズ変更', rotate: '回転', angle: '角度', hudNote: 'Desktop・横画面HUDは44px。スマホ縦画面の外側HUDは40pxと安全なhit slop。Fine controls内の精密操作は44pxを維持。複数選択labelは横画面を含む狭いCanvasで2行とし、S24相当CanvasではTransformを上段へ収めます。',
    hudMobileMulti: '狭いCanvasの複数選択 · S24相当の上段', hudMultiLeft: 'キーを個別に回転', hudMultiRight: '選択範囲を回転', hudMultiLeftLines: ['キーを個別に', '回転'], hudMultiRightLines: ['選択範囲を', '回転'],
    transformCurrent: 'A · Current 15D-C', transformJoined: 'B · Joined segmented', transformPrevious: '比較履歴', transformAdopted: '採用',
    transformCurrentNote: '以前の比較案。控えめな外枠の中に、離れた2つのボタンを配置。',
    transformJoinedNote: 'Productionへ採用。初期15D-A Showcaseの一体型で、2つのボタンを1つのcontrolにまとめます。',
    specimen: '見本', colorPickerSpecimen: '共通カラーピッカーを開く',
  },
} as const

function IconButton({ name, label, pressed, disabled }: { name: IconName; label: string; pressed?: boolean; disabled?: boolean }) {
  return <button className="vds-icon-button" type="button" aria-label={label} aria-pressed={pressed} disabled={disabled}><StudioIcon name={name} /></button>
}

export function VisualDesignShowcase() {
  const { locale } = useAppLanguage()
  const c = copy[locale]
  const [tab, setTab] = useState(0)
  const [card, setCard] = useState(2)
  const [mode, setMode] = useState<'resize' | 'rotate'>('rotate')
  const [comparisonMode, setComparisonMode] = useState<'resize' | 'rotate'>('resize')
  const [specimenColor, setSpecimenColor] = useState('#9958BD')
  const section = (index: number, content: React.ReactNode) => <section className="vds-section" aria-labelledby={`vds-section-${index}`} key={index}>
    <h2 id={`vds-section-${index}`}>{c.sections[index]}</h2>{content}</section>
  const stateLabels = [c.normal, c.hover, c.selected, c.disabled]
  return <main className="visual-design-showcase">
    <header className="vds-hero"><div><p className="vds-eyebrow">indiviJewel Studio · Layout Editor</p><h1>{c.title}</h1><p className="vds-lead">{c.intro}</p><p className="vds-status">{c.status}</p></div><a className="vds-editor-link" href="/?editor">{c.editor}</a></header>
    {section(0, <><p>{c.concept}</p><p>{c.review}</p><div className="vds-type-scale"><strong>Page heading</strong><strong>Dialog / major heading</strong><strong>Section heading</strong><span>Control / body</span><small>Helper / metadata</small></div></>)}
    {section(16, <div className="vds-grid vds-two vds-transform-comparison">{(['current', 'joined'] as const).map(variant => <article className="vds-transform-card" data-variant={variant} key={variant}>
      <h3>{variant === 'current' ? c.transformCurrent : c.transformJoined}<span className={`vds-transform-decision ${variant === 'joined' ? 'vds-transform-adopted' : ''}`}>{variant === 'current' ? c.transformPrevious : c.transformAdopted}</span></h3>
      <div className="vds-transform-stack">
        <div className={`vds-transform-mode vds-transform-${variant}`} role="group" aria-label={variant === 'current' ? c.transformCurrent : c.transformJoined}>
          <button type="button" aria-pressed={comparisonMode === 'resize'} onClick={() => setComparisonMode('resize')}>{c.resize}</button>
          <button type="button" aria-pressed={comparisonMode === 'rotate'} onClick={() => setComparisonMode('rotate')}>{c.rotate}</button>
        </div>
        <button type="button" className="vds-transform-fine-toggle">{c.fine}</button>
      </div>
      <p className="vds-helper">{variant === 'current' ? c.transformCurrentNote : c.transformJoinedNote}</p>
    </article>)}</div>)}
    {section(1, <div className="vds-swatches">{colorTokens.map(token => <div className="vds-swatch" key={token}>
      <span className="vds-swatch-color" style={{ backgroundColor: `var(--ij-color-${token})` }} aria-hidden="true" /><code>--ij-color-{token}</code><span className="vds-swatch-value">{getComputedTokenValue(token)}</span>
    </div>)}</div>)}
    {section(2, <div className="vds-grid vds-two"><article className="vds-comparison vds-current"><h3>{c.current}</h3><span className="vds-current-blue">{c.blueSelected}</span><span className="vds-current-purple">{c.purpleFocus}</span></article><article className="vds-comparison"><h3>{c.candidate}</h3><span className="vds-candidate-selected">{c.purpleSelected}</span><span className="vds-candidate-focus">{c.purpleFocus}</span><span className="vds-candidate-primary">{c.purplePrimary}</span></article></div>)}
    {section(15, <AccentPaletteComparison locale={locale} />)}
    {section(3, <div className="vds-grid vds-four"><div className="vds-surface vds-page">{c.page}</div><div className="vds-surface vds-white">{c.surface}</div><div className="vds-surface vds-subtle">{c.subtle}</div><div className="vds-surface vds-floating">{c.floating}</div></div>)}
    {section(4, <div className="vds-grid vds-three"><div><h3>{c.spacing}</h3><div className="vds-metrics">{[1, 2, 3, 4, 6].map(n => <div key={n}><span className="vds-space-bar" style={{ width: `var(--ij-space-${n})` }} /> <code>--ij-space-{n}</code></div>)}</div></div><div><h3>{c.radius}</h3><div className="vds-radius-list">{['tooltip', 'control', 'panel', 'dialog'].map(name => <span key={name} style={{ borderRadius: `var(--ij-radius-${name})` }}>{name}</span>)}</div></div><div><h3>{c.shadow}</h3><div className="vds-shadow-list"><span>Regular: none</span><span className="vds-shadow-floating">floating</span><span className="vds-shadow-dialog">dialog</span></div><p>{c.compact} · {c.touch}</p></div></div>)}
    {section(5, <><div className="vds-grid vds-four vds-button-groups"><div><h3>{c.primary}</h3><button className="vds-button vds-primary">{c.normal}</button><button className="vds-button vds-primary vds-force-hover">{c.hover}</button><button className="vds-button vds-primary vds-force-active">{c.active}</button><button className="vds-button vds-primary" disabled>{c.disabled}</button></div><div><h3>{c.secondary}</h3><button className="vds-button">{c.normal}</button><button className="vds-button vds-force-hover">{c.hover}</button></div><div><h3>{c.ghost}</h3><button className="vds-button vds-ghost">{c.normal}</button><button className="vds-button vds-ghost vds-force-hover">{c.hover}</button><button className="vds-button vds-ghost vds-pressed" aria-pressed="true">{c.pressed}</button></div><div><h3>{c.destructive}</h3><button className="vds-button vds-danger">{c.destructive}</button><button className="vds-button vds-selected" aria-pressed="true">{c.selected}</button></div></div><p className="vds-helper">{c.buttonNote}</p></>)}
    {section(6, <><p className="vds-helper">{c.iconNote}</p><div className="vds-icon-grid">{icons.map((name, i) => <div className="vds-icon-item" key={name}><IconButton name={name} label={c.iconLabels[i]} /><span>{c.iconLabels[i]}</span></div>)}</div></>)}
    {section(7, <div className="vds-grid vds-three vds-form-grid"><div><h3>{c.input}</h3><label>{c.normal}<input key={locale} defaultValue={c.formValue} /></label><small>{c.formHint}</small><label>{c.focused}<input key={locale} className="vds-force-focus" defaultValue={c.formValue} /></label><label>{c.invalid}<input aria-invalid="true" aria-describedby="vds-invalid-help" defaultValue="" /></label><small id="vds-invalid-help" className="vds-danger-text">{c.invalidHint}</small><label>{c.disabled}<input key={locale} disabled defaultValue={c.formValue} /></label><label>{c.readonly}<input key={locale} readOnly defaultValue={c.formValue} /></label></div><div><h3>{c.select} / {c.textarea}</h3><label>{c.select}<select defaultValue="one"><option value="one">1u</option><option value="two">16 mm</option></select></label><label>{c.textarea}<textarea key={locale} defaultValue={c.formValue} /></label><div className="vds-color-picker-specimen"><span>{c.specimen} · G Berry Middle</span><ColorPickerTrigger value={specimenColor} disabled={false} ariaLabel={c.colorPickerSpecimen} commit={setSpecimenColor} /><code>{specimenColor}</code></div></div><div><h3>{c.checkbox} / {c.radio}</h3><label className="vds-check"><input type="checkbox" defaultChecked />{c.selected}</label><label className="vds-check"><input type="checkbox" />{c.normal}</label><fieldset><legend>{c.radio}</legend><label className="vds-check"><input type="radio" name="vds-radio" defaultChecked />1u</label><label className="vds-check"><input type="radio" name="vds-radio" />16 mm</label></fieldset></div></div>)}
    {section(8, <><div className="vds-tabs" role="tablist" aria-label={c.sections[8]}>{[c.tabOne, c.tabTwo, c.tabThree].map((label, i) => <button id={`vds-tab-${i}`} key={i} type="button" role="tab" tabIndex={tab === i ? 0 : -1} aria-controls="vds-tab-panel" aria-selected={tab === i} className={i === 1 ? 'vds-tab-hover-reference' : i === 2 ? 'vds-tab-focus-reference' : undefined} onClick={() => setTab(i)} onKeyDown={event => {
      const next = event.key === 'ArrowRight' ? (i + 1) % 3 : event.key === 'ArrowLeft' ? (i + 2) % 3 : event.key === 'Home' ? 0 : event.key === 'End' ? 2 : -1
      if (next < 0) return
      event.preventDefault()
      setTab(next)
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
    }}>{label}</button>)}</div><div id="vds-tab-panel" role="tabpanel" aria-labelledby={`vds-tab-${tab}`} className="vds-tab-panel">{c.tabsNote} {c.specimen}: {([c.tabOne, c.tabTwo, c.tabThree] as const)[tab]}</div><button type="button" className="vds-button vds-focus-reference">{c.focused}</button></>)}
    {section(9, <div className="vds-grid vds-four vds-card-grid">{stateLabels.map((label, i) => <label className={`vds-card ${i === 1 ? 'vds-card-hover' : ''} ${card === i ? 'vds-card-selected' : ''}`} key={i}><input type="radio" name="vds-card" checked={card === i} disabled={i === 3} onChange={() => setCard(i)} /><strong>{label}</strong><span>{i === 3 ? c.cardDisabled : c.cardTitle}</span><small>{c.cardDescription}</small></label>)}</div>)}
    {section(10, <div className="vds-grid vds-two"><details><summary>{c.closed}</summary><p>{c.detailBody}</p></details><details open><summary>{c.open}</summary><p>{c.detailBody}</p></details></div>)}
    {section(11, <div className="vds-tooltip" role="tooltip">{c.tooltip}</div>)}
    {section(12, <div className="vds-grid vds-two"><div className="vds-alert vds-warning" role="status">{c.warning}</div><div className="vds-alert vds-error" role="alert">{c.error}</div></div>)}
    {section(13, <div className="vds-dialog-shell" aria-label={c.dialogTitle}><header><h3>{c.dialogTitle}</h3></header><div className="vds-dialog-body"><p>{c.dialogBody}</p><label>{c.dialogForm}<input defaultValue="layout.toml" /></label><details><summary>{c.dialogDetails}</summary><p>{c.dialogDetailBody}</p></details></div><footer><button className="vds-button" type="button">{c.cancel}</button><button className="vds-button vds-primary" type="button">{c.export}</button></footer></div>)}
    {section(14, <div className="vds-hud-scene"><div className="vds-hud"><strong>{c.hudTitle}</strong><div className="vds-hud-row"><IconButton name="zoom-in" label={c.iconLabels[3]} /><IconButton name="zoom-out" label={c.iconLabels[4]} /><IconButton name="fit" label={c.iconLabels[5]} /><IconButton name="undo" label={c.iconLabels[6]} disabled /><IconButton name="redo" label={c.iconLabels[7]} /><IconButton name="duplicate" label={c.iconLabels[10]} pressed /></div><div className="vds-hud-row vds-segmented" role="group" aria-label={c.hudTitle}><button type="button" aria-pressed={mode === 'resize'} onClick={() => setMode('resize')}>{c.resize}</button><button type="button" aria-pressed={mode === 'rotate'} onClick={() => setMode('rotate')}>{c.rotate}</button></div><div className="vds-fine"><strong>{c.fine}</strong><label>{c.angle}<input type="number" defaultValue="15" /></label></div></div><div className="vds-hud-mobile-reference"><strong>{c.hudMobileMulti}</strong><div className="vds-hud-row vds-segmented vds-mobile-multi" role="group" aria-label={c.hudMobileMulti}><button type="button" aria-label={c.hudMultiLeft} aria-pressed="false"><span aria-hidden="true">{c.hudMultiLeftLines.map(line => <span key={line}>{line}</span>)}</span></button><button type="button" aria-label={c.hudMultiRight} aria-pressed="true"><span aria-hidden="true">{c.hudMultiRightLines.map(line => <span key={line}>{line}</span>)}</span></button></div></div><p>{c.hudNote}</p></div>)}
  </main>
}

// Values are displayed as review labels; CSS variables remain the single source of color truth.
function getComputedTokenValue(token: string) {
  if (typeof document === 'undefined') return ''
  return getComputedStyle(document.documentElement).getPropertyValue(`--ij-color-${token}`).trim()
}
