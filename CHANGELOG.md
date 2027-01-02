# Changelog

[日本語](CHANGELOG.ja.md)

## [0.1.3] - 2027-01-02

### Fixed

- Fewer English replies are left untranslated when they contain names or quotes in languages such as Japanese, Chinese and Korean

## [0.1.2] - 2027-01-02

### Changed

- The log keeps the last 1,000 entries instead of 100
- `/language-guard <number>` shows that many log entries, such as `/language-guard 50`. It replaces `/language-guard all`

## [0.1.1] - 2027-01-01

### Fixed

- Replies in languages such as Japanese, Chinese and Korean were taken for English when they contained long names, such as class names and product names

## [0.1.0] - 2026-12-28

### Added

- Detection of replies that switch to English, and translation into the language you set before they appear on screen
- Support for 16 languages
- `/language-guard` command to set the language and show a log of what was translated

[0.1.3]: https://github.com/polisherm/language-guard/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/polisherm/language-guard/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/polisherm/language-guard/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/polisherm/language-guard/releases/tag/v0.1.0
