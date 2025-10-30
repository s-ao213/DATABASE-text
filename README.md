# 問題集 Web版（サンプル）

このフォルダは、定着確認（`established_list.json`）と SQL ドリル（`drill_list.json`）を読み込んで表示する簡易 Web アプリのサンプルです。

## 使い方

1. `index.html` をブラウザで開きます（ローカルファイルで OK）。
2. ページ上部の「リセット」ボタンで回答状態をクリアできます。

## データ形式

- `established_list.json`:
  - id, question, choices, code, answer, another, explanation
- `drill_list.json`:
  - id, question, answer, another, explanation

## SQL 実行について

- `s_characters.sql` と `s_users.sql` に記述された SQL が in-memory DB に適用されます。
- `drill_list.json` の `answer` は、実行結果をテキスト化（ヘッダ行 + タブ区切り）した文字列で指定してください。
  - 例: `name\tsalary\nBob\t4000`

## 注意

- ブラウザで sql.js（WASM）を読み込みます。ファイルは CDN を使用しています。
- 実際の問題集を入れる際は `established_list.json` と `drill_list.json` を編集してください。


