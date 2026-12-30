export const canvas = {
  palette: { title: '追加するキー', instruction: 'キャンバスへドラッグするか、選んでからキャンバスをクリック／タップします。', placement: '{{preset}}を配置中・Escで取り消し', cancel: '配置をキャンセル', place: '{{preset}}を配置', add: 'キーを追加',
    kind: { label: '追加するもの', key: 'キー', set: 'セット' },
    sets: {
      instruction: 'キャンバスへドラッグするか、選んでからキャンバスをクリック／タップします。',
      names: { blank: '無刻印' }, cards: { blank: '無刻印' }, blankSize: '無刻印 {{columns}} × {{rows}}',
      placing_other: '{{name}}（キー{{count}}個）を配置中・Escで取り消し', settings: '{{name}}の設定',
      columns: '列', rows: '行', fewerColumns: '列を減らす', moreColumns: '列を増やす', fewerRows: '行を減らす', moreRows: '行を増やす',
      pitch: 'ピッチ', detail_other: '{{profile}}／{{mount}}／キー{{count}}個／{{width}} × {{height}}u（{{widthMm}} × {{heightMm}}mm）',
    } },
  lifecycle: { duplicate: 'キーを複製', copy: 'キーをコピー', paste: '貼り付け', delete: 'キーを削除', clipboard: 'コピーしたキー', clipboardEmpty: '空', clipboardSummary: '{{kind}}・キー{{keys}}個・貼り付け{{pastes}}回', clipboardKeys: 'キー', clipboardGroup: 'グループ' },
  selectionMode: { controls: '選択モード', select: '選択', pan: '表示を移動', multiSelect: '複数選択', help: '選択中のキーを動かすときはオフにします。', hint: { select: 'キーをタップして選び、ドラッグで動かします。何もないところをなぞると範囲で選べます', multi: 'タップしたキーを選択に足します。もう一度タップすると外れます', pan: '1本指で表示を動かせます。2本指で拡大・縮小できます' }, toggleAria: '複数選択: {{state}}' },
  transform: { controls: '変形の操作', undo: '元に戻す', redo: 'やり直す', mode: '変形モード', resize: 'サイズ変更', rotate: '回転', rotateIndividual: 'キーを個別に回転', rotateIndividualAria: 'キーを個別に回転', rotateSelection: '選択範囲を回転', rotateIndividualCompactLine1: 'キーを個別に', rotateIndividualCompactLine2: '回転', rotateSelectionCompactLine1: '選択範囲を', rotateSelectionCompactLine2: '回転', fineControls: '詳細調整', anchor: '回転の基準点', pivot: '基準点', anchorValue: '回転の基準点 {{anchor}}', relative: '回転量（度）', rotateBy: '回転量', rotateByAria: '回転量（度）', primarySize: '主形状のサイズ（u）', primaryWidth: '幅（u）', primaryHeight: '高さ（u）', apply: '適用', rotationError: '-360〜360を入力してください。', resizeError: '0より大きい値を入力してください。' },
  viewport: { label: 'Playground', canvas: '{{label}}のキャンバス', controls: '表示の操作', zoomIn: '拡大', zoomOut: '縮小', fit: '全体を表示', zoomScale: '表示倍率',
    zoomMenu: { button: '表示倍率 {{zoom}}', title: '表示倍率', reset: '100%に戻す', pinch: 'ピンチでも拡大・縮小できます。' },
    cheatSheet: { open: '操作方法', title: '操作方法', items: {
      select: { input: 'クリック／タップ', action: '選択' }, multi: { input: '複数選択またはShift', action: '追加／解除' },
      marquee: { input: '何もない所をドラッグ', action: '範囲を選択' }, move: { input: 'キーをドラッグ', action: '移動' },
      handle: { input: 'ハンドルをドラッグ', action: '回転／サイズ変更' }, clipboard: { input: 'Ctrl/Cmd+C／V', action: 'コピー／貼り付け（キャンバス上で）' },
      delete: { input: 'Delete', action: '選択中のキーを削除' }, escape: { input: 'Esc', action: '選択を解除／取り消し' },
      wheel: { input: 'ホイール', action: '拡大・縮小' }, pan: { input: 'Space＋左ボタンか中ボタンでドラッグ', action: '表示を移動' },
    } },
  },
} as const
