import { useState } from 'react'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { createLifecycleFixture } from '../features/layout-editor/lifecycle/showcaseFixtures'
import { IO_SAMPLES } from '../features/layout-editor/io/showcaseSamples'

export function IoShowcase() {
  const [fixture, setFixture] = useState(() => ({ layout: createLifecycleFixture('groups').layout, session: {} }))
  return <main className="settings-showcase"><header>
    <p>indiviJewel Studio · Layout Editor</p><h1>Phase 12A · New / Import / Document Session</h1>
    <p>Implementation complete / user review pending · Export (12B) not started</p>
  </header><section aria-label="I/O interactive review">
    <button type="button" onClick={() => setFixture({ layout: createLifecycleFixture('groups').layout, session: {} })}>Reset starting layout (replaces session)</button>
    <p>Importを開きsampleを選択 → Validate input → summaryとIssueを確認 → Replace current layout and import。
      sample選択だけでは表示Documentを変更しません。</p>
    <DisplayPreferenceEditor layout={fixture.layout} documentSession={fixture.session} importSamples={IO_SAMPLES} showLifecycleStatus />
  </section><section><h2>Manual review</h2><ol>
    <li>Keyを選択、Copy → Paste → Paste、Duplicate → UndoでUndo / Redo両branchと発行IDを用意する。</li>
    <li>GeometryでWidthを入力し未確定のままImportをclick。draftだけ破棄され、Cancel / Error / 検証で確定Document・History・Clipboardを維持する。</li>
    <li>Warning sampleを検証しraw値を保持して読み込む。session番号が進み、Selection / Clipboard / Paste / Historyが空になる。</li>
    <li>TOML → KLE → TOML、同sample再Import、正規empty、Entityのみ、New → Add → Undoを比較する。FontとInspector top-level tabは維持する。</li>
    <li><a href="/io-fixtures/layout.toml" download>正常TOML fixture</a> / <a href="/io-fixtures/layout.json" download>正常KLE JSON fixture</a>をローカルへ保存し、file選択、取消、同file再選択を試す。textarea修正後は再検証が必要。</li>
    <li>Modal内のtextarea・buttonでDelete / Ctrl+C / V / Z、Enter改行、IME、Escape、Tab / Shift+Tabとfocus復帰を確認する。</li>
  </ol><p>New / Importは常に旧Historyを置き換え、Undoでは戻せません。実データではなくこのShowcaseを使用してください。</p></section></main>
}
