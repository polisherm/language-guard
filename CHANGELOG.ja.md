# 変更履歴

[English](CHANGELOG.md)

## [0.1.3] - 2027-01-02

### Fixed

- 日本語・中国語・韓国語などの名前や引用を含む英語の返事が、翻訳されずに残ることがある問題を改善

## [0.1.2] - 2027-01-02

### Changed

- ログの保存件数を 100 件から 1,000 件に変更
- `/language-guard 50` のように、表示するログの件数を指定できるように変更。`/language-guard all` は廃止

## [0.1.1] - 2027-01-01

### Fixed

- 長いクラス名や製品名を含む日本語・中国語・韓国語などの返事を、英語と誤って判定する問題を修正

## [0.1.0] - 2026-12-28

### Added

- Claude の返事が英語に切り替わるのを検知し、画面に出る前に設定した言語に翻訳する機能を追加
- 16 言語に対応
- 言語を設定し、翻訳のログを確認できる `/language-guard` コマンドを追加

[0.1.3]: https://github.com/polisherm/language-guard/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/polisherm/language-guard/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/polisherm/language-guard/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/polisherm/language-guard/releases/tag/v0.1.0
