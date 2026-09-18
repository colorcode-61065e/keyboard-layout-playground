import { useMemo, useState } from 'react'
import { DisplayPreferenceEditor } from './DisplayPreferenceEditor'
import { createLifecycleFixture, LIFECYCLE_CASES } from '../features/layout-editor/lifecycle/showcaseFixtures'
import type { LifecycleCase } from '../features/layout-editor/lifecycle/showcaseFixtures'
import './lifecycleShowcase.css'

export function LifecycleShowcase() {
  const [scenario, setScenario] = useState<LifecycleCase>('empty')
  const [reset, setReset] = useState(0)
  const fixture = useMemo(() => createLifecycleFixture(scenario), [scenario])
  return <main className="settings-showcase lifecycle-showcase"><header>
    <p>indiviJewel Studio · Layout Editor</p><h1>Phase 11E · Key Lifecycle</h1>
    <span className="settings-review-status">Implementation complete · Visual review pending (UI refinement)</span>
    <p>基本機能はユーザー確認済み。右隣への複製、Paletteの開閉、狭幅の横scroll、touch配置Previewを再確認するためのShowcaseです。</p>
  </header><section aria-label="Lifecycle interactive review">
    <div className="lifecycle-fixture-controls"><label className="inspector-field"><span>Lifecycle case</span>
      <select value={scenario} onChange={event => setScenario(event.target.value as LifecycleCase)}>
        {LIFECYCLE_CASES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label><button type="button" onClick={() => setReset(value => value + 1)}>Reset this case</button></div>
    <p className="lifecycle-case-instructions">{fixture.instructions}</p>
    <p className="lifecycle-reset-note">Case切替／ResetはShowcase専用のDocument置換です。現在の編集・History・内部Clipboardをresetします。表示外のKeyはFitで全体を確認できます。</p>
    <DisplayPreferenceEditor key={scenario + ':' + reset} layout={fixture.layout} initialSelection={fixture.selection} showLifecycleStatus />
  </section><section className="lifecycle-review-checklist" aria-labelledby="lifecycle-review-heading">
    <h2 id="lifecycle-review-heading">Review checklist</h2><ol>
      <li>EmptyでPaletteが初期展開され、非空caseでは閉じている。Key追加・削除・Undoで開閉が勝手に変わらず、閉じると配置待機だけを取り消す。</li>
      <li>1u caseのA、Raw valuesの0.84uのAを単独Duplicate。GeometryのRotate／EnterやGroupsも、形状全体の幅だけ右隣へ複製される。</li>
      <li>Copy → Paste → Pasteで右へ等間隔に並び、途中のGrid変更や元Key編集に影響されない。Undo / Redoは1操作ずつ戻る。</li>
      <li>GroupsでDuplicate Keys、Duplicate Group、Copy Group、Emptyの複製を比較する。</li>
      <li>Raw valuesでWarning・unset・参照・Legendが変わらないことをInspectorで確認する。</li>
      <li>Delete → Undo → Redo、新規Add → Undo → 別AddでSelection・History・IDを確認する。</li>
      <li>狭幅ではPresetが1行で横scrollできる。touchで横へ動かすとscroll、下へ引くと配置になり、指の上に、Snap前のPrimary下端との24px gapを持つPreviewが見える。</li>
      <li>全12 PresetのDragとClick / Tap、Escape、Canvas外dropを比較。mouse / penとCanvas Tapは従来の中心配置、ズーム／パン後も有効で、追加・削除時に自動Fitしない。</li>
    </ol><p>Copy / PasteはこのEditor内のメモリだけを使用します。入力欄では文字のCopy / Pasteを優先します。</p>
  </section></main>
}
