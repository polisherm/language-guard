# language-guard

[English](README.md)

language-guard は、Claude Code の返事が英語に切り替わるのを検知して、設定した言語に保つ mod です。英語で書かれた段落は、画面に出る前に設定した言語に翻訳します。

Claude Code は、言語を設定し CLAUDE.md で指示していても、セッションの途中から[英語で返事をすることがあります](https://github.com/anthropics/claude-code/issues/96326)。日本語以外の利用者（[韓国語](https://github.com/anthropics/claude-code/issues/104035)、[ドイツ語](https://github.com/anthropics/claude-code/issues/99603)、[スペイン語](https://github.com/anthropics/claude-code/issues/104137)など）にも同じ現象が起きています。

[Opus 5.5 で特に多く](https://github.com/anthropics/claude-code/issues/99704)、Opus 5.6 では大きく減りましたが、なくなってはいません。

## 動作環境

Mods に対応した Claude Code（CLI、デスクトップアプリの Code タブ、VS Code 拡張）

Mods の詳細: [公式ドキュメント](https://code.claude.com/docs/ja/plugins/mods/overview)

## インストール

Claude Code で次のコマンドを順に実行します。`japanese` は使いたい言語に変えてください。

```
/plugin marketplace add polisherm/language-guard
/plugin install language-guard@language-guard
/language-guard japanese
```

最後のコマンドは、Claude Code の設定ファイル `~/.claude/settings.json` の `language` を変更します（`/config language=japanese` とほぼ同等です）。コマンドを実行したとき以外に設定を変更することはありません。

言語が設定されていないと、language-guard は動作しません。

## 対応言語

次のような言語に対応しています。

- アルファベット以外の文字を使う主な言語（日本語、中国語、韓国語、ロシア語など）
- ヨーロッパの主な言語（ドイツ語、フランス語、スペイン語など）

対応言語の一覧は [hooks/languages.ts](hooks/languages.ts) を参照してください。

## 翻訳のしくみ

翻訳には Claude Sonnet を使います。

普段の口調に合わせて翻訳するため、英語になった段落と一緒に直近の返事を渡します。セッションの最初でまだ返事がないときは、CLAUDE.md などの指示を代わりに渡します。口調の指定が書かれていることがあるためです。

会話全体は渡さず、Claude 以外のサービスに送ることもありません。

Claude Code の会話履歴に残るのは訳文です。

## ログ

翻訳しても画面には何も通知しないため、正しく動いているかを後から確かめられるようにログを残します。以下の項目のみ直近の 1,000 件をローカルに保存します。

- 日時
- 言語
- 動作の種類（翻訳した、翻訳に失敗したなど）
- 英語の文字数
- 翻訳にかかった時間

会話の文章は保存しません。

ログの中身は次のコマンドで確認できます。

- `/language-guard`: 直近の 10 件
- `/language-guard 50`: 直近の 50 件（件数は自由に指定できます）

## 注意点

- 翻訳には Claude Code の利用枠を使います。1 回に使う量はわずかで、作者の環境では 1 日に数回ほどでした。
- 人が直接読むことの少ない出力（`claude -p`、Agent SDK、サブエージェント）は、利用枠を無駄に使わないように翻訳の対象から外しています。
- 英語以外の出力とコードブロックに対しては何もしません。
- 翻訳に 60 秒以上かかる場合は、英語のまま表示します。
- language-guard が翻訳に失敗し、返事が英語のまま終わった場合は、セッション本体の Claude に自動で翻訳を依頼します。

## ライセンス

[MIT](LICENSE)
