import { useState } from 'react'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { createLifecycleFixture } from '../features/layout-editor/lifecycle/showcaseFixtures'
import { IO_FIXTURE_URLS, IO_SAMPLES } from '../features/layout-editor/io/showcaseSamples'
import { EXPORT_SHOWCASE_LAYOUTS } from '../features/layout-editor/io/exportShowcaseFixtures'

export function IoShowcase() {
  const [fixture, setFixture] = useState(() => ({ layout: createLifecycleFixture('groups').layout, session: {} }))
  return <main className="settings-showcase"><header>
    <p>indiviJewel Studio · Layout Editor</p><h1>Phase 12 · Import / Export I/O Showcase</h1>
    <p>12A complete / user review passed · 12B implementation complete / user review pending</p>
  </header><section aria-label="I/O interactive review">
    <button type="button" onClick={() => setFixture({ layout: createLifecycleFixture('groups').layout, session: {} })}>Reset starting layout (replaces session)</button>
    <p>Importを開きsampleを選択 → Validate input → summaryとIssueを確認 → Replace current layout and import。
      sample選択だけでは表示Documentを変更しません。</p>
    <DisplayPreferenceEditor layout={fixture.layout} documentSession={fixture.session} importSamples={IO_SAMPLES} showLifecycleStatus />
  </section><section aria-label="Export starting layouts"><h2>Export starting layouts</h2>
    <p>Each choice replaces only this Showcase session, then uses the same production Export dialog and Core adapters as the normal Editor.</p>
    <label className="inspector-field"><span>Choose an Export review case</span><select defaultValue="" onChange={event => {
      const selected = EXPORT_SHOWCASE_LAYOUTS[Number(event.target.value)]
      if (selected) setFixture({ layout: structuredClone(selected.layout), session: {} })
      event.target.value = ''
    }}><option value="" disabled>Select starting layout</option>{EXPORT_SHOWCASE_LAYOUTS.map((item, index) =>
      <option key={item.name} value={index}>{item.name}</option>)}</select></label>
    <ul>{EXPORT_SHOWCASE_LAYOUTS.map(item => <li key={item.name}><strong>{item.name}</strong> — {item.description}</li>)}</ul>
  </section><section><h2>Manual review</h2><ol>
    <li>Keyを選択、Copy → Paste → Paste、Duplicate → UndoでUndo / Redo両branchと発行IDを用意する。</li>
    <li>GeometryでWidthを入力し未確定のままImportをclick。draftだけ破棄され、Cancel / Error / 検証で確定Document・History・Clipboardを維持する。</li>
    <li>Warning sampleを検証しraw値を保持して読み込む。session番号が進み、Selection / Clipboard / Paste / Historyが空になる。</li>
    <li>TOML → KLE → TOML、同sample再Import、正規empty、Entityのみ、New → Add → Undoを比較する。FontとInspector top-level tabは維持する。</li>
    <li><a href={IO_FIXTURE_URLS.toml} download="layout.toml">正常TOML fixture</a> / <a href={IO_FIXTURE_URLS.kle} download="layout.json">正常KLE JSON fixture</a>をローカルへ保存し、file選択、取消、同file再選択を試す。textarea修正後は再検証が必要。</li>
    <li>Modal内のtextarea・buttonでDelete / Ctrl+C / V / Z、Enter改行、IME、Escape、Tab / Shift+Tabとfocus復帰を確認する。</li>
    <li>Exportを開く。TOML previewをCopy / Downloadし、形式切替でKLE Issue、loss未了承/了承、代表ErrorとTOML切替を確認する。</li>
    <li>同じ候補を再Copy / 再Downloadし、filenameだけ変更して本文・了承が変わらないこと、Close→再openで了承がresetすることを確認する。</li>
    <li>Export前にSelection、Copy→Paste→Paste、Duplicate→Undoを用意し、終了後も次のPaste / Undo / Redo、Font、Palette、Viewportが維持されることを確認する。</li>
  </ol><p>New / Importは常に旧Historyを置き換え、Undoでは戻せません。実データではなくこのShowcaseを使用してください。</p></section></main>
}
