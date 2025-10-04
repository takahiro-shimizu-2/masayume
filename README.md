# ミニハッカソン ワークフローオーケストレーター

`要望書.md` とフローチャートの要件を満たす TypeScript 製 CLI です。入力テキストから LLM でインテントを推定し、該当する YAML ワークフローを検索・生成してエージェント実行をシミュレートします。動作ログはすべて `logs/` ディレクトリに保存され、実行結果を後から確認できます。

## ディレクトリ構成

- `src/` – インテント解析、YAML 管理、ワークフロー実行、ロガーなどのソースコード。
- `input/` – 既定の入力ファイル (`request.txt`) を配置する場所。
- `yaml/` – 検索対象となるワークフロー定義。該当が無い場合はこのフォルダに自動生成されます。
- `logs/` – `run-YYYY-MM-DDThh-mm-ss.log` 形式の実行ログを時系列で記録します。
- `dist/` – `tsc` 実行後に生成される JavaScript。

## 使い方

```bash
cd miniハッカソン
# TypeScript をコンパイル
tsc
# デフォルトの入力を使用して実行
node dist/index.js
# 別の入力ファイル (プロジェクトルートからの相対パス) を渡す場合
node dist/index.js custom-inputs/another-request.txt
```

- LLM 呼び出しには `GEMINI_API_KEY`（または `GEMINI_API_TOKEN`）を環境変数で設定してください。失敗した場合はルールベース判定にフォールバックします。
- 必要に応じて `GEMINI_API_BASE_URL` や `GEMINI_INTENT_MODEL` でエンドポイントやモデルを切り替え可能です（既定は `gemini-2.5-flash`）。
- 実行ログは毎回新しいファイルとして `logs/` に残るため、過去の実行履歴も確認できます。
