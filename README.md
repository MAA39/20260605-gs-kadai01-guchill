# Guchill

Guchill は、相談内容に対して匿名掲示板風の複数レスを生成し、気持ちや状況を整理するためのアプリです。

GS課題提出用のプロジェクトです。GitHub Pages では Demoモードで動作し、ローカル環境では Codex app-server を使った AIモードでも動作します。

> これは医療・心理療法・診断・緊急支援の代替ではありません。思考整理と相談補助が目的です。

## 主な機能

- 相談内容から匿名掲示板風のスレを作成
- 「名無しさん＠現実確認」「名無しさん＠共感中」のような住民レスを生成
- `>>5` のようなレス参照をクリックして該当レスへ移動
- 生成中プレビューで待ち時間中の進行を表示
- 追加相談を書いて同じスレにレスを増やす
- LocalStorage にスレを保存
- 保存済みスレの検索、並び替え、削除、JSONエクスポート
- GitHub Pages では Codex が使えないため Demoモードで疑似レスを生成

## 使い方

### GitHub Pages

GitHub Pages ではブラウザだけで Demoモードとして動きます。

```text
https://maa39.github.io/20260605-gs-kadai01-guchill/
```

### ローカル実行

```bash
npm install
npm run dev
```

ブラウザで次を開きます。

```text
http://127.0.0.1:3000
```

ローカルで AIモードを使う場合は、`codex` CLI がインストール済みでログイン済みである必要があります。

## 開発コマンド

| コマンド | 内容 |
| --- | --- |
| `npm run dev` | Expressサーバーを起動 |
| `npm test` | Node test とテスト用ビルドを実行 |
| `npm run typecheck` | TypeScript の型チェック |
| `npm run build:pages` | GitHub Pages 用の静的ファイルを `docs/` に生成 |
| `npm run spawn` | Codex app-server の起動確認 |
| `npm run init` | Codex app-server の initialize 確認 |
| `npm run console` | Codex app-server へ1ターン問い合わせ |

## ディレクトリ構成

```text
src/
  server.ts
  codexAppServerClient.ts
  boardPrompt.ts
  safetyPrecheck.ts
public/
  index.html
  app.js
  chatClient.js
  demoResponder.js
  threadStore.js
  boardText.js
  progress.js
scripts/
  build-pages.js
docs/
  GitHub Pages 用の静的ファイル
test/
  自動テスト
```

## 補足

AIモードではサーバー側から `codex app-server` を起動し、Codex に相談文を渡して掲示板風レスを生成します。Demoモードでは GitHub Pages のようにサーバーや Codex が使えない環境でも確認できるよう、ブラウザ内で固定ロジックのレスを返します。
