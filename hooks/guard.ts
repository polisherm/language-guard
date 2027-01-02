import type { EngineInterface, Register, TurnStepChunk } from 'claude-code'
import { buildTranslatePrompt, isEnglish, isSettled, resolveLanguage, splitCodeBlocks, takeParagraphs } from './detect'
import { LANGUAGES, toEnglishName, type Language } from './languages'

// language-guard keeps a session in the language of the `language` setting.
//
// - turn.step: holds each text block until it is settled in the language. Paragraphs written in English
//   are translated as they complete and streamed in order, so the screen and the transcript both carry the translation.
// - tool.call: when the text before a tool call was English, the next tool result reminds the model in its language.
// - turn.complete: when the final reply is still English (the translation failed), a prompt asks for a rewrite.
//
// Non-interactive sessions (`claude -p`, the Agent SDK) are left alone: a script reads their output, and a
// translation there would change what it parses and spend a model call on every turn. Subagents are left alone too.

/**
 * The model that translates. The alias always points to the latest Sonnet.
 * Translations appear without notice, so a mistake is hard to spot: Sonnet is used because it is accurate enough.
 * Haiku costs less, but it sometimes added sentences that were not in the English.
 */
const MODEL = 'sonnet'
/** Replies handed to the translator as samples of the tone, and how much of each */
const SAMPLES = 6
const SAMPLE_CHARS = 800
/** How many of the latest messages are searched for those replies */
const SAMPLE_MESSAGES = 50
/** The longest translation taken, in tokens. About 15,000 characters of English fit in it */
const MAX_TOKENS = 8000
/**
 * How long a paragraph may wait for its translation. After that, it is shown in English.
 * Measured with Sonnet: 5 seconds for 1,500 characters, 22 seconds for 8,000. 60 seconds is enough for MAX_TOKENS.
 */
const TIMEOUT_MS = 60_000
/** After the first paragraph, short paragraphs are joined up to this many characters, to cut the number of calls */
const JOINED_CHARS = 1500

// The text before a tool call was English: set at the end of the step, cleared by the next tool result
let englishStep = false
// A rewrite was asked for at the end of the last turn: the reply to it is not asked again, even if still English
let rewriteRequested = false
// Where a person may have written how Claude speaks, as the engine hands them to Claude: the output style, and the
// instruction files (CLAUDE.md, AGENTS.md, rules). Kept in memory only
let outputStyle = ''
let instructions = ''

function toText(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

/**
 * One entry of the log that `/language-guard` shows. The log is kept across sessions.
 * Never put any text of the conversation in it.
 */
type LogEntry = {
  /** ISO time */
  at: string
  lang: string
  /**
   * - `translated`: Sonnet translated the English, and the translation was shown
   * - `failed`: the translation failed, and the English was shown as it was
   * - `askedRewrite`: the final reply was still English after that, so Claude itself was asked to write it again
   */
  action: 'translated' | 'failed' | 'askedRewrite'
  /** Characters of English handled */
  chars: number
  ms?: number
}

const LOG_KEY = 'log'
/** How many entries are kept: about 100 KB. The store holds 4 MiB, and a write over that fails */
const LOG_SIZE = 1000

async function record($: EngineInterface, entry: Omit<LogEntry, 'at'>): Promise<void> {
  try {
    const prev = (await $.store.get(LOG_KEY)) as LogEntry[] | undefined
    const next = [...(Array.isArray(prev) ? prev : []), { at: new Date().toISOString(), ...entry }].slice(-LOG_SIZE)
    await $.store.set(LOG_KEY, next)
  } catch {
    // The log is a convenience; the guard works without it
  }
}

/** Formats the time of a log entry for `/language-guard`: `YYYY-MM-DD HH:mm:ss` in the viewer's time zone */
export function formatLocalTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** How each action reads in `/language-guard` */
const LABELS: Record<LogEntry['action'], string> = {
  translated: 'Translated',
  failed: 'Could not translate',
  askedRewrite: 'Asked Claude to rewrite',
}

/** How many of the latest entries `/language-guard` shows. `/language-guard <number>` shows that many */
const RECENT_ENTRIES = 10

/**
 * What `/language-guard` shows of the log: counts by action over the whole log, then the latest entries, newest first.
 * @param log the saved entries, the oldest first
 * @param count how many entries to list, 1 or more
 */
export function formatLog(log: readonly LogEntry[], count = RECENT_ENTRIES): string {
  // A log saved by an earlier version may hold actions that are no longer recorded
  const known = log.filter((e) => e.action in LABELS)
  if (known.length === 0) return 'No English caught yet.'
  const counts = new Map<string, number>()
  for (const e of known) counts.set(LABELS[e.action], (counts.get(LABELS[e.action]) ?? 0) + 1)
  const lines = [
    `Last ${known.length} actions (since ${formatLocalTime(known[0]!.at).slice(0, 10)})`,
    [...counts].map(([k, v]) => `${k}: ${v}`).join(', '),
    '',
    ...known.slice(-count).reverse().map((e) => {
      const time = e.ms === undefined ? '' : ` in ${(e.ms / 1000).toFixed(1)} s`
      return `${formatLocalTime(e.at)}  ${LABELS[e.action]}: ${e.chars} characters of English${time} (${e.lang})`
    }),
  ]
  if (known.length > count) lines.push('', `${known.length - count} older entries. To show more: /language-guard <number>`)
  return lines.join('\n')
}

/** The first line of `/language-guard`: the language in force, or how to set one */
export function formatStatus(setting: unknown): string {
  const lang = resolveLanguage(setting)
  if (lang) return `Language: ${lang.native}`
  const why = toText(setting).trim() ? `"${toText(setting).trim()}" is not supported` : 'no language is set'
  return `language-guard is off: ${why}. Set one with /language-guard <language>, for example /language-guard japanese.`
}

/**
 * Runs `/language-guard <language>`: writes `language` in Claude Code's settings file, `~/.claude/settings.json`.
 * Nothing else in this mod writes to that file. A language that is not supported is not written.
 */
async function setLanguage($: EngineInterface, name: string): Promise<string> {
  const lang = resolveLanguage(name)
  if (!lang) {
    return `"${name}" is not supported. The language setting was not changed.\n\nSupported: ${LANGUAGES.map((l) => `${toEnglishName(l)} (${l.native})`).join(', ')}`
  }
  // The setting also goes to Claude as words, so a bare code is spelled out; a variant such as `zh-tw` is kept
  const value = name.toLowerCase() === lang.code ? toEnglishName(lang) : name
  try {
    const { deny } = await $.config.set({ key: 'language', value })
    if (deny) return `The language setting could not be changed: ${deny}`
  } catch (err) {
    return `The language setting could not be changed: ${err instanceof Error ? err.message : String(err)}`
  }
  return `Language set to ${lang.native}.`
}

/** Finds the language to translate into, or null when nothing should be translated in this session */
async function resolveTargetLanguage($: EngineInterface, agentId: string | undefined): Promise<Language | null> {
  if (agentId) return null
  // `claude -p` runs as `sdk-cli`, the Agent SDK as `sdk-ts` / `sdk-py`. $.session.surfaces() is no test:
  // the desktop app can hold a session with none attached for a while
  if (((await $.env.get('CLAUDE_CODE_ENTRYPOINT')) ?? '').startsWith('sdk-')) return null
  return resolveLanguage(((await $.settings.read()) as { language?: unknown }).language)
}

/**
 * Whether a translation is so short that something must be missing: under a tenth of the English.
 * Short texts are not checked, as a sentence can be much shorter in another language.
 */
function isTooShort(translation: string, english: string): boolean {
  return english.length >= 200 && translation.length < english.length / 10
}

/**
 * `text` in `lang`, in the voice of the session; `text` itself when it cannot be translated.
 *
 * The translator reads only the English and the last few replies, never the whole conversation: most of what it
 * translates is a line or two, and a call that carried the conversation would grow with it, to hundreds of thousands
 * of tokens. The replies are there for the tone; the output style and the instruction files stand in for them until
 * there is one. `$.model.fork` cannot help there: it has nothing to fork before the first turn ends.
 * @param signal aborts when the turn is interrupted
 */
async function translate($: EngineInterface, text: string, lang: Language, signal: AbortSignal): Promise<string> {
  const start = Date.now()
  try {
    const messages = await $.session.messages({ last: SAMPLE_MESSAGES })
    const samples = ('deny' in messages ? [] : messages)
      .filter((m) => m.role === 'assistant' && m.text.trim() && !isEnglish(m.text, lang))
      .slice(-SAMPLES)
      .map((m) => m.text.slice(0, SAMPLE_CHARS))
    const system = buildTranslatePrompt(lang, samples, [outputStyle, instructions].filter(Boolean).join('\n\n'))
    // The model can return the text as it was, so an answer still in English gets one more try
    for (let i = 0; i < 2; i++) {
      const timeoutMs = TIMEOUT_MS - (Date.now() - start)
      if (timeoutMs <= 0) break
      const r = await $.model.complete(
        { model: MODEL, system, prompt: `<text>\n${text}\n</text>`, maxTokens: MAX_TOKENS, timeoutMs },
        { signal },
      )
      // An error, a timeout, or a translation cut off at the limit
      if (!r.isAnswered || r.usage.output_tokens >= MAX_TOKENS) break
      const out = r.text.trim()
      if (out && !isEnglish(out, lang) && !isTooShort(out, text)) {
        await record($, { lang: lang.code, action: 'translated', chars: text.length, ms: Date.now() - start })
        return out
      }
    }
  } catch {
    // Stream the original; the rewrite request at turn.complete is the last net
  }
  await record($, { lang: lang.code, action: 'failed', chars: text.length, ms: Date.now() - start })
  return text
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'language-guard',
      description: 'Set the language to keep Claude in, or show the current one and the recent log',
      argumentHint: '[language | number of log entries]',
    })
    return next(e)
  })

  // These two only read, and change nothing
  on('prompt.attachment', { type: 'output_style_instructions' }, async (_, e, next) => {
    outputStyle = toText(e.text)
    return next(e)
  })

  on('prompt.context', async (_, e, next) => {
    instructions = e.blocks.find((b) => b.name === 'claudeMd')?.text ?? ''
    return next(e)
  })

  on('command.run', { command: 'language-guard' }, async ($, e) => {
    const arg = e.args.trim()
    const count = /^[1-9]\d*$/.test(arg) ? Number(arg) : undefined
    if (arg && !count) return { text: await setLanguage($, arg) }
    const log = (await $.store.get(LOG_KEY)) as LogEntry[] | undefined
    const { language } = (await $.settings.read()) as { language?: unknown }
    return { text: `${formatStatus(language)}\n\n${formatLog(Array.isArray(log) ? log : [], count)}` }
  })

  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    if (!englishStep || e.agentId) return result
    const lang = await resolveTargetLanguage($, e.agentId)
    if (!lang || 'deny' in result) return result
    // Of the tools called in parallel in one step, only the first result carries the reminder
    englishStep = false
    return { ...result, context: [...(result.context ?? []), lang.stepReminder] }
  })

  // The text blocks of a step are held and split into paragraphs; English paragraphs are translated and streamed.
  // A block settled in the language stops being split and streams straight through.
  // Translations run while the model is still writing and are streamed in paragraph order; the wait is the first paragraph's.
  // An envelope (an engine chunk) streams only after the text of its block: text that overtakes its envelope past
  // the block's end is dropped, and the reply loses its body.
  // A block ends at the next chunk that is not text (tool, thinking, stop) or at text of another index.
  on('turn.step', async function* ($, e, next) {
    const lang = await resolveTargetLanguage($, e.agentId)
    if (!lang) {
      return yield* next(e)
    }
    let index = -1
    let released = -1
    let proto: TurnStepChunk & { kind: 'text' } = { kind: 'text', index: 0, text: '' }
    // Chunks of a block before it is split into paragraphs; streamed as they are if the block settles
    let held: TurnStepChunk[] = []
    let envelopes: TurnStepChunk[] = []
    let buf = ''
    let whole = ''
    let started = false
    const queue: { promise: Promise<void>; text?: string }[] = []

    // Puts a piece in line to be streamed. Code blocks go as they are, so a translation can never change them
    function enqueue(piece: string) {
      for (const part of splitCodeBlocks(piece)) {
        const body = part.text.trim()
        if (part.isCode || !isEnglish(body, lang!)) {
          queue.push({ promise: Promise.resolve(), text: part.text })
          continue
        }
        const [before, after] = [part.text.slice(0, part.text.indexOf(body)), part.text.trimStart().slice(body.length)]
        const item: { promise: Promise<void>; text?: string } = { promise: Promise.resolve() }
        item.promise = translate($, body, lang!, next.signal).then((t) => {
          item.text = before + t + after
        })
        queue.push(item)
      }
    }

    // Streams the translated paragraphs in order; with `all`, waits for the rest and streams them all
    async function* drain(all: boolean): AsyncGenerator<TurnStepChunk> {
      while (queue.length > 0) {
        if (queue[0]!.text === undefined) {
          if (!all) return
          await queue[0]!.promise
        }
        yield { ...proto, text: queue.shift()!.text! }
      }
    }

    async function* endBlock(): AsyncGenerator<TurnStepChunk> {
      if (buf) enqueue(buf)
      yield* drain(true)
      for (const c of [...held, ...envelopes]) if (c.kind !== 'text') yield c
      index = -1
      held = []
      envelopes = []
      buf = ''
      started = false
    }

    const stream = next(e)
    for await (const c of stream) {
      yield* drain(false)
      if (c.kind === 'text') {
        if (c.index === released) {
          yield c
          continue
        }
        if (index !== -1 && c.index !== index) yield* endBlock()
        if (index === -1) {
          proto = c
          whole = ''
        }
        index = c.index
        buf += c.text
        whole += c.text
        if (!started) held.push(c)
        if (isSettled(whole, lang)) {
          // Before splitting began, stream the held chunks as they are; after, stream the rest as a paragraph; from here, pass through
          released = c.index
          if (started) {
            enqueue(buf)
            yield* drain(true)
          }
          for (const h of [...held, ...envelopes]) if (!started || h.kind !== 'text') yield h
          index = -1
          held = []
          envelopes = []
          buf = ''
          started = false
          continue
        }
        // The first paragraph is translated at once, so that something appears soon
        for (let p = takeParagraphs(buf, started ? JOINED_CHARS : 1); p.head; p = takeParagraphs(buf, JOINED_CHARS)) {
          started = true
          enqueue(p.head)
          buf = p.rest
        }
        continue
      }
      if (index !== -1) {
        if (c.kind === 'engine') {
          ;(started ? envelopes : held).push(c)
          continue
        }
        yield* endBlock()
      }
      yield c
    }
    if (index !== -1) yield* endBlock()
    // result.answer is the original English from beneath; the model is still reminded to switch back
    const result = await stream.result
    if (result.toolUses.length > 0 && isEnglish(result.answer, lang)) englishStep = true
    return result
  })

  // e.answer is the reply after turn.step translated it: English remains only where the translation failed
  on('turn.complete', async ($, e, next) => {
    if (e.reason === 'answer') {
      const lang = await resolveTargetLanguage($, e.agentId)
      if (lang) {
        if (rewriteRequested) {
          rewriteRequested = false
        } else if (isEnglish(e.answer, lang)) {
          rewriteRequested = true
          await record($, { lang: lang.code, action: 'askedRewrite', chars: e.answer.length })
          void $.prompt.submit({ text: lang.answerReminder })
        }
      }
    }
    return next(e)
  })
}
