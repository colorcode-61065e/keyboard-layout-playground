# Keyboard Layout Playground

キーボードの物理レイアウトをブラウザ上で作成・編集できる Web アプリと、レイアウトをテキストで書くための独自記法 **KLP TOML** のガイドです。

A browser-based editor for physical keyboard layouts, with KLP TOML — a text format that keeps row- and column-staggered layouts readable.

- **Playground:** https://klp.indivijewel.app/
- **KLP TOML ガイド:** https://klp.indivijewel.app/guide
- **KLP TOML Editor:** https://klp.indivijewel.app/toml-editor

![Keyboard Layout Playground](.github/images/playground.png)

## できること

- キャンバス上でキーを選択し、移動・回転・サイズ変更する(PC とスマートフォンの両方に対応)
- テンプレートから新しいレイアウトを作る
- KLE JSON / KLP TOML の読み込みと書き出し、PNG / SVG 画像の書き出し、原寸大で印刷できる PDF の書き出し
- KLP TOML を書きながらレイアウトをリアルタイムに確認する(KLP TOML Editor。エラーは行の位置に表示)
- 印字フォントやグリッドなど、編集環境の設定
- 日本語と英語の UI 切り替え

## KLP TOML を作った理由

レイアウト共有で広く使われている [Keyboard Layout Editor](http://www.keyboard-layout-editor.com/) の JSON(KLE JSON)は、キーを行ごとに並べ、前のキーからの相対位置で書く形式です。そのためカラムスタッガード(列ごとに縦位置がずれる配列)を書くと、行をまたいで相対位置を打ち消し合う記述になり、テキストから形を思い浮かべにくくなります。

KLP TOML では、キーの並び(`run`)ごとに起点と方向を指定します。行方向にも列方向にも同じ書き方ができるので、カラムスタッガードも直感的に書けます。

```toml
# KLP TOML: 列ごとに起点をずらすだけ
version = 1

[[run]]
start = [0, 0.5]
direction = "column"
keys = ["Q", "A", "Z"]

[[run]]
start = [1, 0.25]
direction = "column"
keys = ["W", "S", "X"]

[[run]]
start = [2, 0]
direction = "column"
keys = ["E", "D", "C"]
```

```json
// 同じレイアウトを KLE JSON で書いた場合
[
  [{"a": 7, "x": 2}, "E"],
  [{"y": -0.75, "x": 1}, "W"],
  [{"y": -0.75}, "Q"],
  [{"y": -0.5, "x": 2}, "D"],
  [{"y": -0.75, "x": 1}, "S"],
  [{"y": -0.75}, "A"],
  [{"y": -0.5, "x": 2}, "C"],
  [{"y": -0.75, "x": 1}, "X"],
  [{"y": -0.75}, "Z"]
]
```

書き方の詳細は [KLP TOML ガイド](https://klp.indivijewel.app/guide) にまとめています。

## 技術構成

- React 19 / TypeScript / Vite
- SVG と Pointer Events による描画・編集(Playground のキャンバスに Canvas やエディタ系ライブラリは使っていません)
- KLP TOML Editor の入力欄は CodeMirror 6(このページを開いたときだけ読み込みます)
- Vitest と fast-check によるテスト(幾何計算や編集履歴などはプロパティベーステストで検証)
- i18next による日本語・英語対応
- Cloudflare Workers(静的アセット配信)でホスティング。main へのマージで自動デプロイ

## 設計と構成

実装前に要件・内部モデル・TOML 仕様・編集操作のルールを仕様書にまとめ、それに沿って実装しています。

```
src/
  core/          UI に依存しない部分(内部モデル、幾何計算、編集トランザクションと履歴、KLE JSON / KLP TOML の入出力、検証)
  features/
    layout-editor/  Playground の編集 UI
    toml-guide/     KLP TOML ガイドのページ
    toml-editor/    KLP TOML Editor のページ
  shared/        i18n、印字フォントなど
```

内部モデルを入出力形式から切り離しているので、KLE JSON と KLP TOML のどちらから読み込んでも同じモデルとして編集でき、どちらにも書き出せます。

## 開発

Node.js 24 を使います(`.node-version` を参照)。

```sh
npm ci
npm run dev    # 開発サーバー
npm test       # テスト
npm run lint
npm run build
```

開発サーバーでは、`/?editor` やコンポーネント確認用の `/?showcase=...` も開けます。

印字フォントの Neo Retro(廻想体 ネクスト ユーピー B)は、利用条件の都合で、いまは選べないようにしています。開発でも本番でも一覧に出ず、前に選んでいた人には Neutral で表示します。フォントのファイルも、利用条件によりリポジトリに入れていません。

戻すときは、`src/shared/legend-fonts/registry.ts` の `NEO_RETRO_ENABLED` を `true` にします。開発では、[公式の配布ページ](https://moji-waku.com/kaiso/)から Web フォントを取得して `assets/fonts-source/kaisotai-next-up-b/kaiso_up_web/Kaisotai-Next-UP-B.woff2` に置き、`npm run fonts:neo-retro` を実行します。本番では、`VITE_NEO_RETRO_FONT_URL` にフォントの URL を設定してビルドします。

## ライセンス

- ソースコード: [MIT License](LICENSE)
- 同梱フォント(`public/fonts/`、`assets/fonts-source/`): 各フォントのライセンスに従います。出典と利用条件は各フォルダの `SOURCE.txt` とライセンスファイルを参照してください。
- 画像書き出しの「デスク」の画像(`src/shared/desk-images/`、元の画像は `assets/desk-images-source/`): 木目・革・光は、作者が Google の Gemini アプリで生成した AI 画像を加工したものです。木目の元の画像には、SynthID(目に見えない電子透かし)を入れたという記録(C2PA)が付いています。革と光の元の画像に、この記録はありません。細かい粒は画像生成を使わず、スクリプトで作りました。どの画像をどう加工したかは [`assets/desk-images-source/SOURCE.txt`](assets/desk-images-source/SOURCE.txt) を参照してください。
