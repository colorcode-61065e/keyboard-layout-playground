import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { I18nextProvider } from 'react-i18next'
import type { ReactNode } from 'react'
import { KeyInspector } from '../inspector/KeyInspector'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { createSettingsShowcaseLayout } from './showcaseFixtures'
import { EditorSettingsContent } from './EditorSettingsPanel'
import { SETTINGS_SECTIONS, settingsSummary } from './settingsNavigation'
import { MultiKeyPropertyEditor } from '../inspector/MultiKeyPropertyEditor'
import { MarqueeOverlay } from '../selection/MarqueeOverlay'
import { appI18n, createAppI18n } from '../../../shared/i18n/i18n'
import { SELECTABLE_LEGEND_FONT_PRESETS } from '../../../shared/legend-fonts/registry'

const renderInLocale = (locale: 'en' | 'ja', element: ReactNode) => renderToStaticMarkup(
  <I18nextProvider i18n={createAppI18n(locale)}>{element}</I18nextProvider>,
)

beforeEach(async () => { await appI18n.changeLanguage('en') })

it('renders Settings as a semantic third tab with five closed section headings and no detail controls', () => {
  const html = renderToStaticMarkup(<KeyInspector layout={createSettingsShowcaseLayout()} selection={{ selectedKeyIds: [] }} issues={[]}
    interactionActive={false} commit={() => 'noop'} commitDocument={() => 'noop'} setSelection={vi.fn()}
    initialTab="settings" fontPreference={{ presetId: 'starlight', onChange: vi.fn() }} />)
  expect(html.match(/role="tab"/g)).toHaveLength(3)
  expect(html).toMatch(/role="tab"[^>]+aria-selected="true"[^>]*>Settings/)
  expect(html.match(/aria-expanded="false" aria-controls="[^"]+"><strong>/g)).toHaveLength(5)
  expect(html.indexOf('Layout info')).toBeLessThan(html.indexOf('Grid &amp; Units'))
  // One-line summaries: the preset's name only; its Japanese font name shows once the section is open.
  expect(html).toContain('<span class="selection-row-summary">Starlight</span>')
  expect(html).toContain('0.25 × 0.25 u')
  // The tab already says Settings: no heading repeats it.
  expect(html).not.toContain('<h3>Settings</h3>')
  expect(html).not.toContain('<input')
  expect(html).not.toContain('<select')
})
it.each(SETTINGS_SECTIONS)('opens only $id in place, with no Back control', ({ id }) => {
  const html = renderToStaticMarkup(<EditorSettingsContent open={id} onOpenChange={vi.fn()}
    layout={createSettingsShowcaseLayout()} disabled={false} commit={() => 'noop'}
    fontPreference={{ presetId: 'starlight', onChange: vi.fn() }} />)
  expect(html.includes('Back to Settings')).toBe(false)
  expect(html.match(/class="settings-section[" ]/g)).toHaveLength(1)
  expect(html.match(/aria-expanded="true" aria-controls="[^"]+"><strong>/g)).toHaveLength(1)
  // Radio buttons: the legend fonts, the unit segment and the snap mode cards.
  const radios = { 'legend-font': 7, 'grid-units': 2, snap: 3 } as Partial<Record<string, number>>
  expect(html.match(/type="radio"/g) ?? []).toHaveLength(radios[id] ?? 0)
  if (id === 'legend-font') expect(html.includes('checked="" value="starlight"')).toBe(true)
  // The headings and their summaries stay; the fields are only in the open section.
  const start = html.indexOf('class="settings-panel"')
  const end = html.indexOf('class="inspector-accordion-item"', start)
  const panel = html.slice(start, end === -1 ? undefined : end)
  expect(panel.includes('Measurement unit')).toBe(id === 'grid-units')
  expect(panel.includes('Layout name')).toBe(id === 'layout-info')
  expect(panel.includes('Author')).toBe(id === 'layout-info')
  expect(panel.includes('Snap mode')).toBe(id === 'snap')
  expect(panel.includes('Group color strength')).toBe(id === 'display')
  expect(panel.includes('Layout background color')).toBe(id === 'display')
})
it('locks Formal details during gestures while leaving the Display Preference independently usable', () => {
  const html = SETTINGS_SECTIONS.map(({id}) => renderToStaticMarkup(<EditorSettingsContent open={id} onOpenChange={vi.fn()}
    layout={createSettingsShowcaseLayout()} disabled commit={() => 'noop'}
    fontPreference={{ presetId: 'neutral', onChange: vi.fn() }} />)).join('')
  expect(html.match(/disabled=""/g)).toHaveLength(11)
  expect(html).not.toMatch(/type="radio"[^>]*disabled/)
})
it('derives updated summaries from current values, including mm and font preference, without writing Formal values', () => {
  const layout = createSettingsShowcaseLayout()
  layout.editor.measurementUnit = 'mm'
  layout.editor.gridSpacing = { x: 18 / 19.05, y: 17 / 19.05 }
  layout.editor.showGrid = false
  layout.editor.groupOpacity = .7
  layout.editor.snapMode = 'relative-grid'
  const before = structuredClone(layout)
  expect(settingsSummary(layout, 'grid-units')).toBe('18 × 17 mm')
  expect(settingsSummary(layout, 'layout-info')).toBe('Legend font comparison · Not set')
  expect(settingsSummary(layout, 'display')).toBe('Grid hidden · Groups shown (color strength 70%)')
  expect(settingsSummary(layout, 'snap')).toBe('Relative grid')
  expect(settingsSummary(layout, 'legend-font', { presetId: 'pixel', onChange: vi.fn() })).toBe('Pixel (BestTen-CRT)')
  expect(layout).toEqual(before)
})
it('shows raw multiline layout metadata in the independent localized overview and detail fields', () => {
  const layout = createSettingsShowcaseLayout()
  layout.metadata.name = '  日本語\n<title>  '
  layout.metadata.author = ' Author \\n literal '
  for (const [locale, section, name, author] of [
    ['en', 'Layout info', 'Layout name', 'Author'],
    ['ja', 'レイアウト情報', 'レイアウト名', '作者名'],
  ] as const) {
    const root = renderInLocale(locale, <EditorSettingsContent open={undefined} onOpenChange={vi.fn()} layout={layout}
      disabled={false} commit={() => 'noop'} />)
    const detail = renderInLocale(locale, <EditorSettingsContent open="layout-info" onOpenChange={vi.fn()} layout={layout}
      disabled={false} commit={() => 'noop'} />)
    expect(root).toContain(`<strong>${section}</strong>`)
    expect(root).toContain('日本語')
    expect(root).toContain('&lt;title&gt;')
    expect(detail).toContain(`aria-label="${name}"`)
    expect(detail).toContain(`aria-label="${author}"`)
    expect(detail).toContain('  日本語')
    expect(detail).toContain(' Author \\n literal ')
  }
})
it('renders the selected Snap behavior, common position-only note, and unchanged enum values in both locales', () => {
  for (const [locale, title, open, help] of [
    ['en', 'Snap mode', 'Open Settings Snap mode', 'New keys and moved keys snap the nearest of their four corners to the grid.'],
    ['ja', 'スナップモード', '設定「スナップモード」を開く', '新規配置と移動で、キーの4つの角のうち、いちばん近いものがグリッドに吸着します。'],
  ] as const) {
    const layout = createSettingsShowcaseLayout()
    const root = renderInLocale(locale, <EditorSettingsContent open={undefined} onOpenChange={vi.fn()} layout={layout}
      disabled={false} commit={() => 'noop'} fontPreference={{ presetId: 'neutral', onChange: vi.fn() }} />)
    const detail = renderInLocale(locale, <EditorSettingsContent open="snap" onOpenChange={vi.fn()} layout={layout}
      disabled={false} commit={() => 'noop'} />)
    expect(open).toBeTruthy()
    expect(root).toMatch(new RegExp(`aria-expanded="false" aria-controls="[^"]+"><strong>${title}</strong>`))
    expect(root).toContain(`<strong>${title}</strong>`)
    expect(detail).toContain(`<h3>${title}</h3>`)
    // Each mode is a card with its description. The group's legend repeats the heading, so it is kept for
    // screen readers only: still the fieldset's name, no longer shown twice.
    expect(detail).toContain(`<fieldset class="choice-group choice-group-cards"><legend class="choice-visually-hidden">${title}</legend>`)
    expect(detail).not.toContain(`<legend class="choice-group-label">${title}</legend>`)
    expect(detail).toContain(`<small class="choice-description">${help}`)
    expect(detail).toContain('settings-snap-note')
    expect(detail).toContain('value="grid"')
    expect(detail).toContain('value="relative-grid"')
    expect(detail).toContain('value="free"')
  }
})
it.each([
  ['grid', 'the next move snaps a corner of the key you drag', '次に移動すると、つかんだキーの角が吸着します'],
  ['relative-grid', 'only the movement distance snaps', '移動量だけをグリッド刻みに合わせます'],
  ['free', 'Keys move and are placed freely', '自由に移動・配置します'],
] as const)('describes %s without changing its selected value', (mode, english, japanese) => {
  for (const [locale, phrase] of [['en', english], ['ja', japanese]] as const) {
    const layout = createSettingsShowcaseLayout()
    layout.editor.snapMode = mode
    const before = structuredClone(layout)
    const html = renderInLocale(locale, <EditorSettingsContent open="snap" onOpenChange={vi.fn()} layout={layout}
      disabled={false} commit={() => 'noop'} />)
    expect(html).toContain(phrase)
    expect(html).toMatch(new RegExp(`<input type="radio"[^>]*checked=""[^>]*value="${mode}"|<input type="radio"[^>]*value="${mode}"[^>]*checked=""`))
    expect(layout).toEqual(before)
  }
})
it('formats every Display visibility combination in both locales and only shows strength for shown groups', () => {
  const cases = [
    [true, true, .25, 'Grid shown · Groups shown (color strength 25%)', 'グリッド 表示・グループ 表示（色の濃さ25%）'],
    [false, true, 0, 'Grid hidden · Groups shown (color strength 0%)', 'グリッド 非表示・グループ 表示（色の濃さ0%）'],
    [true, false, 1, 'Grid shown · Groups hidden', 'グリッド 表示・グループ 非表示'],
    [false, false, .375, 'Grid hidden · Groups hidden', 'グリッド 非表示・グループ 非表示'],
  ] as const
  for (const [showGrid, showGroups, groupOpacity, enSummary, jaSummary] of cases) {
    const layout = createSettingsShowcaseLayout()
    layout.groups = []
    Object.assign(layout.editor, { showGrid, showGroups, groupOpacity })
    const before = structuredClone(layout)
    expect(settingsSummary(layout, 'display', undefined, createAppI18n('en').t)).toBe(enSummary)
    expect(settingsSummary(layout, 'display', undefined, createAppI18n('ja').t)).toBe(jaSummary)
    expect(layout).toEqual(before)
  }
})
it('shows a separate localized background summary and reuses the shared raw color field', () => {
  const layout = createSettingsShowcaseLayout()
  for (const [locale, summary, label, picker] of [
    ['en', '<span class="selection-row-summary">Background #E8E8E8</span>', 'Layout background color', 'Layout background color picker'],
    ['ja', '<span class="selection-row-summary">背景 #E8E8E8</span>', 'レイアウト背景色', 'レイアウト背景色のカラーピッカー'],
  ] as const) {
    const root = renderInLocale(locale, <EditorSettingsContent open={undefined} onOpenChange={vi.fn()} layout={layout}
      disabled={false} commit={() => 'noop'} />)
    const detail = renderInLocale(locale, <EditorSettingsContent open="display" onOpenChange={vi.fn()} layout={layout}
      disabled={false} commit={() => 'noop'} />)
    expect(root).toContain(summary)
    // No swatch in the heading: a pale color on the grey heading read as an empty checkbox or radio.
    expect(root).not.toContain('settings-background-swatch')
    expect(detail).toContain(`aria-label="${label}"`)
    expect(detail).toContain(`aria-label="${picker}"`)
    expect(detail).toContain('value="#E8E8E8"')
  }
  layout.appearance.backgroundColor = 'invalid raw color'
  const invalid = renderInLocale('en', <EditorSettingsContent open="display" onOpenChange={vi.fn()} layout={layout}
    disabled={false} commit={() => 'noop'} />)
  expect(invalid).toContain('value="invalid raw color"')
  expect(invalid).not.toContain('Layout background color picker')
})
it('formats the seven selectable Legend Font summaries from locale display names without changing preferences', () => {
  const layout = createSettingsShowcaseLayout()
  const enNames = ['Noto Sans JP', 'M PLUS 1p', 'Nikumaru Font', 'Kurobara Cinderella', 'Hakkou Mincho', 'BestTen-CRT', '851Gkktt']
  const jaNames = ['Noto Sans JP', 'M PLUS 1p', 'にくまるフォント', '黒薔薇シンデレラ', '白光明朝', 'ベストテンCRT', '851ゴチカクット']
  expect(SELECTABLE_LEGEND_FONT_PRESETS).toHaveLength(7)
  for (const [index, font] of SELECTABLE_LEGEND_FONT_PRESETS.entries()) {
    const onChange = vi.fn()
    const preference = { presetId: font.id, onChange }
    expect(settingsSummary(layout, 'legend-font', preference, createAppI18n('en').t))
      .toBe(`${font.label} (${enNames[index]})`)
    expect(settingsSummary(layout, 'legend-font', preference, createAppI18n('ja').t))
      .toBe(`${font.label}（${jaNames[index]}）`)
    expect(preference.presetId).toBe(font.id)
    expect(onChange).not.toHaveBeenCalled()
  }
  // A Neo Retro preference left from before shows as Neutral, the font it is drawn with.
  expect(settingsSummary(layout, 'legend-font', { presetId: 'neo-retro', onChange: vi.fn() }, createAppI18n('en').t))
    .toBe('Neutral (Noto Sans JP)')
})
it('lists the seven selectable presets in the Legend Font picker, Neo Retro left out, with preset IDs as radio values', () => {
  const layout = createSettingsShowcaseLayout()
  for (const [locale, names] of [
    ['en', ['Noto Sans JP', 'M PLUS 1p', 'Nikumaru Font', 'Kurobara Cinderella', 'Hakkou Mincho', 'BestTen-CRT', '851Gkktt']],
    ['ja', ['Noto Sans JP', 'M PLUS 1p', 'にくまるフォント', '黒薔薇シンデレラ', '白光明朝', 'ベストテンCRT', '851ゴチカクット']],
  ] as const) {
    const html = renderInLocale(locale, <EditorSettingsContent open="legend-font" onOpenChange={vi.fn()}
      layout={layout} disabled={false} commit={() => 'noop'}
      fontPreference={{ presetId: 'gothic', onChange: vi.fn() }} />)
    for (const name of names) expect(html).toContain(name)
    for (const preset of SELECTABLE_LEGEND_FONT_PRESETS) expect(html).toContain(`value="${preset.id}"`)
    expect(html.match(/name="legend-font-preset"/g)).toHaveLength(7)
    expect(html).not.toContain('value="neo-retro"')
    expect(html).not.toMatch(/Neo Retro|Kaisotai|廻想体|disabled=""/)
    expect(html).toContain('checked="" value="gothic"')
  }
})
it('uses size 5 except in the isolated 1..5 size row and widens every multi-character key', () => {
  const layout = createSettingsShowcaseLayout()
  expect(validateKeyboardLayout(layout).filter(issue => issue.severity === 'error')).toEqual([])
  const texts = layout.keys.flatMap(key => Object.values(key.legend.text))
  for (const text of ['A', 'Q', '1', '1 !', 'Esc', 'Tab', 'Shift', 'Ctrl', 'Fn', 'Enter', 'Backspace', '英数', 'かな', '無変換', '変換', '半角/全角', '← ↑ → ↓', '☆', '♡', 'Num\nLock']) expect(texts).toContain(text)
  for (const key of layout.keys) {
    if (key.id.startsWith('size-')) expect(key.legend.defaultSize).toBe(Number(key.id.slice(5)))
    else expect(key.legend.defaultSize).toBe(5)
    if (Object.values(key.legend.text).some(text => text && [...text].length > 1)) expect(key.shape.primary.width).toBeGreaterThanOrEqual(1.25)
  }
  for (const width of [.84, .89, 1]) expect(layout.keys.some(key => key.shape.primary.width === width)).toBe(true)
  expect(layout.keys.some(key => key.rotation !== 0)).toBe(true)
  expect(layout.keys.some(key => key.shape.secondary !== undefined)).toBe(true)
  expect(layout.keys.some(key => key.keycapStyle.profile === 'JEWEL')).toBe(true)
})
it('renders Mixed bulk input empty and an explicit Apply without collapsing raw undefined to 3', () => {
  const keys = createSettingsShowcaseLayout().keys.slice(0, 2)
  delete keys[0].legend.defaultSize
  const html = renderInLocale('en', <MultiKeyPropertyEditor view="legend" unit="u" keys={keys} disabled={false} commit={() => 'noop'} />)
  // A slider with no thumb and a dot per size, said "Mixed values": nothing is collapsed to the built-in 3.
  expect(html).toContain('slider-mixed')
  expect(html).toContain('aria-valuetext="Mixed values"')
  expect(html).toContain('<output class="inspector-slider-value" aria-hidden="true" data-inherited="true">Mixed values</output>')
  expect(html).toContain('Position color and size overrides are kept')
})
it('draws a noninteractive Editor-only marquee with screen-constant stroke', () => {
  const bounds = { minX: -1, minY: -2, maxX: 3, maxY: 4 }
  const html = renderToStaticMarkup(<MarqueeOverlay bounds={bounds} pixelsPerU={128} />)
  expect(html).toContain('pointer-events="none"')
  expect(html).toContain('width="4" height="6"')
  expect(html).toContain('stroke-width="0.015625"')
  expect(renderToStaticMarkup(<MarqueeOverlay pixelsPerU={64} />)).toBe('')
})

it('keeps each Settings summary to one short value: the layout name, the color, the preset', () => {
  const layout = createSettingsShowcaseLayout()
  layout.metadata.name = 'Split 42'
  layout.metadata.author = 'kiyu'
  const html = renderToStaticMarkup(<EditorSettingsContent open={undefined} onOpenChange={vi.fn()} layout={layout}
    disabled={false} commit={() => 'noop'} fontPreference={{ presetId: 'pixel', onChange: vi.fn() }} />)
  const summaries = [...html.matchAll(/<span class="selection-row-summary">(.*?)<\/span><span class="inspector-accordion-chevron"/g)].map(match => match[1])
  expect(summaries[0]).toBe('Split 42')
  expect(summaries[1]).toBe('0.25 × 0.25 u')
  expect(summaries[3]).toBe('Background #E8E8E8')
  expect(summaries[4]).toBe('Pixel')
  expect(html).not.toContain('kiyu')
})

it('shows the background field with the same square swatch as every other color field', () => {
  const css = readFileSync('src/features/layout-editor/settings/settings.css', 'utf8')
  expect(css).not.toContain('.color-picker-swatch')
})
