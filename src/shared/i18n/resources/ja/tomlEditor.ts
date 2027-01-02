export const tomlEditor = {
  tomlEditor: {
    title: 'KLP TOML Editor',
    about: 'このエディタについて',
    lead: 'KLP TOML を書くと、そのままレイアウトが表示されます。できたレイアウトは Playground で開いて、キーを直接動かして仕上げられます。',
    editorLabel: 'KLP TOML',
    placeholder: 'version = 1 から書き始めます',
    previewLabel: 'プレビュー',
    status: {
      ready_other: 'キー {{count}}個',
      empty: 'キーもパーツもありません',
      error_other: 'エラー {{count}}件',
      stale: 'エラーを直すまで、最後に読み込めたレイアウトを表示しています',
    },
    actions: {
      label: '操作',
      openInPlayground: 'Playgroundで開く',
      openInPlaygroundDisabled: 'エラーを直すと Playground で開けます',
      openFile: 'ファイルを開く',
      save: '保存',
      sample: 'サンプルに戻す',
      guide: '書き方ガイド',
    },
    issues: {
      heading: '問題',
      none: '問題はありません',
      line: '{{line}}行目',
      jump: '{{line}}行目へ移動',
    },
    fileReadError: 'ファイルを読み込めませんでした',
  },
} as const
