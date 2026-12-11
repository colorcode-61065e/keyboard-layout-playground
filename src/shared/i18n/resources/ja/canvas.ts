export const canvas = {
  palette: { title: 'キーパレットからキーを追加', disclosure: 'キー追加パレットを開閉', instruction: 'Canvasへドラッグするか、選択してからCanvasをクリック／タップします。', placement: '{{preset}}を配置・Escapeでキャンセル', cancel: '配置をキャンセル', place: '{{preset}}を配置', add: 'キーを追加' },
  lifecycle: { controls: 'キー操作', duplicate: 'キーを複製', copy: 'キーをコピー', paste: '貼り付け', delete: 'キーを削除', clipboard: '内部Clipboard', clipboardEmpty: '空', clipboardSummary: '{{kind}}・キー{{keys}}個・貼り付け{{pastes}}回', clipboardKeys: 'キー', clipboardGroup: 'グループ' },
  selectionMode: { controls: '選択モード', select: '選択', pan: '表示を移動', multiSelect: '複数選択', help: '選択中のキーを移動するときはOFFにします。', hint: { select: 'キーをタップして選び、ドラッグで動かします。何もないところをなぞると範囲で選べます', multi: 'タップしたキーを選択に足します。もう一度タップすると外れます', pan: '1本指で表示を動かせます。2本指で拡大・縮小できます' }, toggleAria: '複数選択: {{state}}' },
  transform: { controls: 'Editor変形操作', history: '履歴操作', undo: '元に戻す', redo: 'やり直す', mode: '変形モード', resize: 'サイズ変更', rotate: '回転', rotateIndividual: 'キーを個別に回転', rotateIndividualAria: 'キーを個別に回転', rotateSelection: '選択範囲を回転', rotateIndividualCompactLine1: 'キーを個別に', rotateIndividualCompactLine2: '回転', rotateSelectionCompactLine1: '選択範囲を', rotateSelectionCompactLine2: '回転', fineControls: '詳細調整', closeFineControls: '詳細調整を閉じる', anchor: '回転アンカー', pivot: '基準点', anchorValue: '回転アンカー {{anchor}}', relative: '回転量（度）', rotateBy: '回転量', rotateByAria: '回転量（度）', primarySize: 'Primaryサイズ（u）', primaryWidth: 'Primaryの幅（u）', primaryHeight: 'Primaryの高さ（u）', apply: '適用', rotationError: '-360〜360を入力してください。', resizeError: '0より大きい値を入力してください。' },
  viewport: { label: 'レイアウトエディター', canvas: '{{label}}のCanvas', controls: 'Viewport操作', zoomIn: '拡大', zoomOut: '縮小', fit: '全体を表示', zoomScale: 'ズーム倍率',
    zoomMenu: { button: '表示倍率 {{zoom}}', title: '表示倍率', reset: '100%に戻す', pinch: 'ピンチでも拡大・縮小できます。' },
    cheatSheet: { open: '操作方法', title: '操作チートシート', items: {
      select: { input: 'クリック／Tap', action: '選択' }, multi: { input: '複数選択またはShift', action: '追加／解除' },
      marquee: { input: '背景Drag', action: '範囲選択' }, move: { input: 'Key Drag', action: '移動' },
      handle: { input: 'Handle', action: '回転／サイズ変更' }, clipboard: { input: 'コピー／貼り付け', action: 'Canvas上でCtrl/Cmd+C／V' },
      delete: { input: 'Delete', action: '選択Keyを削除' }, escape: { input: 'Escape', action: '選択解除／キャンセル' },
      wheel: { input: 'Wheel', action: 'Zoom' }, pan: { input: 'Space＋左／中ボタンDrag', action: 'Pan' },
    } },
  },
} as const
