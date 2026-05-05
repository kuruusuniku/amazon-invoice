# amazon-invoice

Amazon.co.jp の適格証明書（インボイス）を自動取得する CLI ツール。

指定年の購入履歴から、カード別または全件で注文を抽出し、CSV 一覧の出力と適格請求書 PDF の一括ダウンロードを行います。

## 必要なもの

- [Bun](https://bun.sh/) v1.0+
- Amazon.co.jp アカウント

## インストール

```bash
git clone https://github.com/kuruusuniku/amazon-invoice.git
cd amazon-invoice
bun install
bunx playwright install chromium
```

## 使い方

### 1. Amazon にログイン（初回・セッション切れ時）

```bash
bun run login
```

ブラウザが起動するので Amazon にログインし、ターミナルで Enter を押してください。
Cookie が `storage-state.json` に保存されます。

### 2. 注文取得 + PDF ダウンロード

```bash
# カード下4桁でフィルタ
bun run fetch -- --year 2025 --card 1234

# 全カード（フィルタなし）
bun run fetch -- --year 2025 --all

# 月の範囲指定
bun run fetch -- --year 2025 --all --start-month 4 --end-month 6

# CSV のみ（PDF ダウンロードしない）
bun run fetch -- --year 2025 --card 1234 --list-only

# 出力先を変更
bun run fetch -- --year 2025 --all --output ./my-output
```

### オプション

| オプション | 説明 |
|---|---|
| `--year <年>` | **必須** 対象年 (例: 2025) |
| `--card <下4桁>` | カード下4桁でフィルタ (例: 1234) |
| `--all` | 全カードの注文を取得（カードフィルタなし） |
| `--start-month <月>` | 開始月 (1-12) |
| `--end-month <月>` | 終了月 (1-12) |
| `--list-only` | CSV 出力のみ（PDF をダウンロードしない） |
| `--output <dir>` | 出力ディレクトリ (デフォルト: `./output`) |

`--card` と `--all` はどちらか一方を指定してください。

## 出力

### CSV

`output/amazon_{年}_{カード下4桁 or all}.csv`

```
注文日,注文ID,金額,カード下4桁,商品名
2025-01-15,250-1234567-1234567,3980,1234,"商品名A / 商品名B"
```

Excel で開く場合も文字化けしないよう BOM 付き UTF-8 で出力します。

### PDF

`output/pdfs_{年}_{カード下4桁 or all}/` に保存:

```
20250115_250-1234567-1234567_3980.pdf
```

## 注意事項

- `storage-state.json` には Amazon のセッション情報が含まれます。**Git にコミットしないでください**（`.gitignore` で除外済み）
- Amazon のページ構造が変更された場合、セレクタの修正が必要になることがあります
- レートリミット対策として、リクエスト間に 1.5〜3 秒のランダムな待機を入れています

## ライセンス

MIT
