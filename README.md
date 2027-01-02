# language-guard

[日本語](README.ja.md)

> 한국어: Claude Code의 답변이 영어로 출력되는 것을 감지하여, 화면에 표시되기 전에 설정한 언어로 자동 번역합니다.
>
> 中文：自动检测 Claude Code 输出中的英文回复，并在显示前将其翻译为你设置的语言。

language-guard is a Claude Code mod that detects when Claude's replies switch to English and keeps them in the language you set. It translates English paragraphs into that language before they appear on screen.

Claude Code sometimes switches to English partway through a session, even if you have set a language and added instructions to CLAUDE.md. Users of many languages have reported this, including [Japanese](https://github.com/anthropics/claude-code/issues/96326), [Korean](https://github.com/anthropics/claude-code/issues/104035), [German](https://github.com/anthropics/claude-code/issues/99603), and [Spanish](https://github.com/anthropics/claude-code/issues/104137).

It happens [most often with Opus 5.5](https://github.com/anthropics/claude-code/issues/99704). It is much less common with Opus 5.6, but it has not gone away.

## Requirements

A version of Claude Code that supports mods (CLI, Code tab in the desktop app, or VS Code extension)

More about mods: [official documentation](https://code.claude.com/docs/en/plugins/mods/overview)

## Installation

Run these commands in Claude Code, in order. Replace `japanese` with your language:

```
/plugin marketplace add polisherm/language-guard
/plugin install language-guard@language-guard
/language-guard japanese
```

The last command changes `language` in the Claude Code settings file, `~/.claude/settings.json` (nearly equivalent to `/config language=japanese`). language-guard does not change your settings at any other time.

language-guard does nothing until a language is set.

## Supported languages

language-guard supports languages such as:

- Major languages that do not use the Latin alphabet (Japanese, Chinese, Korean, Russian, etc.)
- Major European languages (German, French, Spanish, etc.)

See [hooks/languages.ts](hooks/languages.ts) for the full list.

## How translation works

language-guard uses Claude Sonnet to translate.

To match Claude's usual tone, it sends Sonnet the English paragraphs along with Claude's most recent replies. At the start of a session, when there are no replies yet, it sends instructions such as CLAUDE.md instead, because they may specify a tone.

It does not send the whole conversation, and it does not send anything to services other than Claude.

The Claude Code conversation history keeps the translation.

## Log

language-guard does not show a notification when it translates, so it keeps a log that you can use to check that it is working. It saves only the following items, for the last 1,000 entries, on your computer:

- Date and time
- Language
- Action (translated, failed to translate, etc.)
- Number of English characters
- Time taken to translate

It does not save any text from your conversations.

You can view the log with these commands:

- `/language-guard`: the last 10 entries
- `/language-guard 50`: the last 50 entries (you can use any number)

## Notes

- Translation counts toward your Claude Code usage. Each translation uses only a small amount. In the author's environment, there were a few translations a day.
- To avoid wasting usage, language-guard does not translate output that people rarely read directly (`claude -p`, the Agent SDK, and subagents).
- language-guard does nothing to code blocks or to output in languages other than English.
- If translation takes more than 60 seconds, the text is shown in English.
- If language-guard fails to translate and a reply stays in English, it automatically asks the main Claude in your session to translate the reply.

## License

[MIT](LICENSE)
