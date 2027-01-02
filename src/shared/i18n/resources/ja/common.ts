export const common = {
  app: {
    language: { label: '表示言語', ja: '日本語', en: 'English' },
    editor: { brand: 'indiviJewel Box', title: 'Keyboard Layout Playground', authorLink: 'kiyuのXプロフィール', intro: {
      lead1: 'キーボードレイアウトを自由に試しながら、作成・編集できるページです。',
      lead2: 'PC・スマートフォンのどちらからでも操作できます。',
      template: '「ファイル」のメニューから、テンプレートを使って新しいレイアウトを作成できます。',
      edit: 'キャンバス上のキーを直接選択して、位置の調整や回転ができます。さらに細かな編集は「詳細」から行えます。',
      export: '作成したレイアウトは、KLE JSONをはじめ、KLP TOML、PNG画像、SVG画像、原寸で印刷できるPDFとして書き出し（保存）できます。',
      settings: '「詳細」の設定タブでは、グリッドサイズや印字フォントなど、編集環境の設定を変更できます。',
      tomlGuidePrefix: 'KLP TOMLの書き方は',
      tomlGuideLink: 'TOMLガイド',
      tomlGuideSuffix: 'で紹介しています。',
      feedbackPrefix: 'Keyboard Layout Playgroundへのご意見・ご要望がありましたら、',
      feedbackLink: 'フィードバックフォーム',
      feedbackSuffix: 'からお知らせください。',
    } },
  },
  common: {
    backTo: '{{target}}に戻る',
    on: 'オン',
    off: 'オフ',
    actions: { apply: '適用', cancel: 'キャンセル', clear: 'クリア', close: '閉じる', back: '戻る', backToMenu: 'メニューに戻る', remove: '削除', create: '作成' },
    states: { unset: '未指定', mixed: '複数の値', none: 'なし', empty: '空', notApplicable: '対象外', unnamed: '（名前なし）' },
    warningCount_other: '警告 {{count}}件', keyCount_other: 'キー{{count}}個', partCount_other: 'パーツ{{count}}個', keysAndParts: '{{keys}}・{{parts}}', groupCount_other: 'グループ{{count}}個', tagCount_other: 'タグ{{count}}個', memberCount_other: 'メンバー{{count}}個',
  },
  colorPicker: {
    title: '色を選択', close: 'カラーピッカーを閉じる', current: '現在の色', new: '新しい色', hue: '色相',
    saturation: '彩度', value: '明度', svArea: '彩度と明度。キーボードでは下の数値入力を使用できます',
    hex: 'HEX', r: 'R', g: 'G', b: 'B', rName: '赤', gName: '緑', bName: '青', invalid: '6桁のHEX色か0〜255のRGB値を入力してください。',
  },
} as const
