# Changelog / 変更履歴

## 0.1.1 - 2027-01-01

### English

- Fixed replies in languages such as Japanese, Chinese and Korean being taken for English when they contain long names, such as class names and product names

### 日本語

- 日本語・中国語・韓国語などの返事に長いクラス名や製品名が含まれていると、英語と誤って判定する問題を修正しました

## 0.1.0 - 2026-12-28

### English

First release.

- Detects when Claude's replies switch to English and translates them into the language you set before they appear on screen
- Supports 16 languages
- `/language-guard` sets the language and shows a log of what was translated

### 日本語

最初のリリースです。

- Claude の返事が英語に切り替わるのを検知し、画面に出る前に設定した言語に翻訳します
- 16 言語に対応しています
- `/language-guard` で言語を設定し、翻訳のログを確認できます
