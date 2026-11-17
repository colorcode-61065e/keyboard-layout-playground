import type { CSSProperties } from 'react'
import { HudIcon } from '../features/layout-editor/viewport/HudIcon'
import type { AppLocale } from '../shared/i18n/languagePreference'
import { ACCENT_CANDIDATES, contrastRatio } from './accentCandidates'
import type { AccentCandidate } from './accentCandidates'
import './accentPaletteComparison.css'

const labels = {
  en: {
    intro: 'Seven accent families are shown on the same neutral UI. G Berry Middle is adopted; A–F remain review alternatives. The cards use local colors to preserve the comparison.',
    baseline: 'Former baseline · review alternative', alternate: 'Review alternative', adopted: 'Selected: G Berry Middle',
    main: 'Main', hover: 'Hover', active: 'Active', soft: 'Soft', softHover: 'Soft hover', text: 'Accent text',
    primary: 'Primary action', secondary: 'Secondary hover', tab: 'Selected tab', card: 'Selected card',
    focus: 'Focus ring', white: 'White surface', page: 'Page surface', hud: 'Pressed HUD control', link: 'Accent text link',
    warning: 'Warning Amber', danger: 'Danger Red', key: 'Off-white key', group: 'Purple Group',
    contrast: 'Contrast', whiteMain: 'White / Main', textSoft: 'Accent text / Soft', focusPage: 'Focus / Page', focusSurface: 'Focus / Surface', borderSoft: 'Selected border / Soft',
    artwork: 'Artwork color reference',
  },
  ja: {
    intro: '同じNeutral UIで7つのAccent familyを比較します。G ベリー寄り／中間を正式採用し、A〜Fはレビュー用の別案として残します。各カードの色は比較用のローカル指定です。',
    baseline: '旧基準 · レビュー用別案', alternate: 'レビュー用別案', adopted: '採用: G ベリー寄り／中間',
    main: 'Main', hover: 'Hover', active: 'Active', soft: 'Soft', softHover: 'Soft hover', text: 'Accent text',
    primary: 'Primary action', secondary: 'Secondary hover', tab: '選択中のタブ', card: '選択カード',
    focus: 'Focus ring', white: '白いSurface', page: 'Page Surface', hud: '押下中HUD', link: 'Accent text link',
    warning: 'Warning Amber', danger: 'Danger Red', key: 'オフホワイトKey', group: 'Purple Group',
    contrast: 'コントラスト', whiteMain: '白 / Main', textSoft: 'Accent text / Soft', focusPage: 'Focus / Page', focusSurface: 'Focus / Surface', borderSoft: '選択border / Soft',
    artwork: 'Artwork色の参照',
  },
} as const

function reviewVariables(candidate: AccentCandidate): CSSProperties {
  return {
    '--vds-review-main': candidate.main,
    '--vds-review-hover': candidate.hover,
    '--vds-review-active': candidate.active,
    '--vds-review-soft': candidate.soft,
    '--vds-review-soft-hover': candidate.softHover,
    '--vds-review-text': candidate.text,
    '--vds-review-focus': candidate.focus,
  } as CSSProperties
}

export function AccentPaletteComparison({ locale }: { locale: AppLocale }) {
  const t = labels[locale]
  return <div className="vds-accent-comparison" id="vds-accent-comparison">
    <p className="vds-helper">{t.intro}</p>
    <div className="vds-accent-grid">{ACCENT_CANDIDATES.map(candidate => {
      const colors = [
        [t.main, candidate.main], [t.hover, candidate.hover], [t.active, candidate.active],
        [t.soft, candidate.soft], [t.softHover, candidate.softHover], [t.text, candidate.text],
      ] as const
      const contrasts = [
        [t.whiteMain, contrastRatio('#FFFFFF', candidate.main)],
        [t.textSoft, contrastRatio(candidate.text, candidate.soft)],
        [t.focusPage, contrastRatio(candidate.focus, '#F5F4F7')],
        [t.focusSurface, contrastRatio(candidate.focus, '#FFFFFF')],
        [t.borderSoft, contrastRatio(candidate.main, candidate.soft)],
      ] as const
      return <article key={candidate.id} className={`vds-accent-card${candidate.impression ? ' vds-accent-card-new' : ''}`} data-accent-id={candidate.id} data-adopted={candidate.id === 'g' ? 'true' : undefined} aria-labelledby={`vds-accent-title-${candidate.id}`} style={reviewVariables(candidate)}>
        <header className="vds-accent-heading"><div><span className="vds-accent-id">{candidate.id.toUpperCase()}</span><h3 id={`vds-accent-title-${candidate.id}`}>{candidate.name[locale]}</h3></div>{candidate.id === 'g' ? <strong className="vds-accent-adopted">{t.adopted}</strong> : <small>{candidate.id === 'a' ? t.baseline : t.alternate}</small>}</header>
        {candidate.impression && <p className="vds-accent-impression">{candidate.impression[locale]}</p>}
        <div className="vds-accent-main-swatch"><strong>{candidate.main}</strong><span>{t.main}</span></div>
        <dl className="vds-accent-swatches">{colors.map(([role, hex]) => <div key={role} data-accent-role={role}><dt>{role}</dt><dd><span className="vds-accent-chip" style={{ backgroundColor: hex }} aria-hidden="true" /><code>{hex}</code></dd></div>)}</dl>
        <div className="vds-accent-specimen" aria-label={`${candidate.name[locale]} · ${t.primary}`}>
          <div className="vds-accent-actions"><button type="button" className="vds-review-primary">{t.primary}</button><button type="button" className="vds-review-secondary">{t.secondary}</button></div>
          <div className="vds-accent-selections"><div className="vds-review-tabs"><span className="vds-review-selected-tab">{t.tab}</span></div><label className="vds-review-selected-card"><input type="radio" name={`vds-review-card-${candidate.id}`} defaultChecked /><span>{t.card}</span></label></div>
          <div className="vds-accent-focus-pair"><div className="vds-accent-focus-white"><span>{t.white}</span><button type="button" className="vds-review-focus">{t.focus}</button></div><div className="vds-accent-focus-page"><span>{t.page}</span><button type="button" className="vds-review-focus">{t.focus}</button></div></div>
          <div className="vds-accent-utility"><button type="button" className="vds-review-hud" aria-label={t.hud} aria-pressed="true"><HudIcon name="duplicate" /></button><span>{t.hud}</span><a href="#vds-accent-comparison">{t.link}</a></div>
        </div>
        <div className="vds-accent-reference"><div className="vds-accent-safety"><span className="vds-review-warning">{t.warning}</span><span className="vds-review-danger">{t.danger}</span></div><div className="vds-accent-artwork"><span>{t.artwork}:</span><span className="vds-review-key">{t.key}</span><span className="vds-review-group">{t.group}</span></div></div>
        <div className="vds-accent-contrast"><h4>{t.contrast}</h4><dl>{contrasts.map(([label, ratio]) => <div key={label}><dt>{label}</dt><dd>{ratio.toFixed(2)}:1</dd></div>)}</dl></div>
      </article>
    })}</div>
  </div>
}
